/**
 * Web Audio player for the original signal and the spectrogram-synthesized signal.
 * Plays notes around A3 = 220 Hz at the configured tempo, applying spectrogram gains
 * so cut or filtered regions are silenced in the rebuilt signal.
 * @returns Public APIs.
 */
let player = new function () {

    /**
     * Public methods.
     */
    let publicAPIs = {};

    /**
     * Reference frequency for the fundamental "a" note (in Hz).
     */
    const BASE_A_HZ = 220;

    /**
     * Duration of a note of length 1 (in seconds).
     */
    let secondsPerBeat = 0.5;

    /**
     * Gabor transform structure currently being played.
     */
    let playedAnalysis = null;

    /**
     * Shared Web Audio context and active buffer source node.
     */
    let audioContext = null;
    let sourceNode = null;

    /**
     * Active playback state: track name ("signal" or "synthesis"), start timestamp,
     * visible interval, and animation frame ID.
     */
    let playingName;
    let startTime = 0;
    let activePart = null;
    let followId = null;

    /**
     * Callback invoked with the current playback position in [0, 1], or undefined when stopped.
     */
    publicAPIs.onmove = () => { };

    /**
     * Callback invoked with the active track name, or undefined when stopped.
     */
    publicAPIs.onchange = () => { };

    /**
     * Returns the name of the currently playing track, or undefined if stopped.
     * @returns {String|undefined} Active track name.
     */
    publicAPIs.getPlaying = () => {
        return playingName;
    }

    /**
     * Sets the playback tempo in quarter notes per minute.
     * If audio is currently playing, restarts seamlessly from the current position.
     * @param {Number} tempo Tempo in beats per minute.
     */
    publicAPIs.setTempo = (tempo) => {
        if (!(tempo > 0)) return;
        const nextSeconds = 60 / tempo;
        if (secondsPerBeat === nextSeconds) return;
        const currentName = playingName;
        const position = getPosition();
        publicAPIs.stop();
        secondsPerBeat = nextSeconds;
        if (currentName && playedAnalysis && activePart) {
            play(currentName, playedAnalysis, { from: position, to: activePart.to });
        }
    }

    /**
     * Renders the signal or its spectrogram-rebuilt version into a PCM Float32Array.
     * @param {*} analysis Gabor transform structure with its underlying signal.
     * @param {Boolean} isRebuilt True to apply spectrogram cut/filter gains.
     * @param {Number} sampleRate Output sample rate in Hz.
     * @returns {Float32Array} Rendered mono audio samples in [-1, 1].
     */
    publicAPIs.render = (analysis, isRebuilt, sampleRate) => {
        const signal = analysis.getSignal();
        const timeScale = musicManager.getTimeScale();
        const duration = signal.getDuration();

        if (!(timeScale > 0) || !(duration > 0) || !(secondsPerBeat > 0) || !(sampleRate > 0)) {
            return new Float32Array(0);
        }

        const length = Math.ceil(duration / timeScale * secondsPerBeat * sampleRate);
        if (length <= 0) return new Float32Array(0);

        const sound = new Float32Array(length);
        const invFade = 1 / (0.006 * sampleRate);

        /**
         * Returns a time-varying gain function interpolated across spectrogram columns.
         */
        const gainsOf = (frequency) => {
            if (!isRebuilt) return () => 1;
            const gains = analysis.getGains(frequency);
            const maxIndex = gains.length - 1;
            return (i) => {
                const x = (i / length) * maxIndex;
                const k = Math.floor(x);
                const nextGain = k + 1 < gains.length ? gains[k + 1] : gains[k];
                return gains[k] + (x - k) * (nextGain - gains[k]);
            };
        };

        const tracks = signal.getTracks();
        let maxNoteVolume = 0;

        for (let t = 0; t < tracks.length; t++) {
            const track = tracks[t];
            let start = 0;

            for (let n = 0; n < track.length; n++) {
                const note = track[n];
                if (note.vol > maxNoteVolume) maxNoteVolume = note.vol;

                const size = note.d / timeScale * secondsPerBeat * sampleRate;
                if (note.vol > 0 && size > 0) {
                    const invSize = 1 / size;
                    const frequency = signal.getFrequency(note);
                    const gain = gainsOf(frequency);
                    const phaseStep = 2 * Math.PI * frequency * BASE_A_HZ / sampleRate;
                    const endEdge = start + size;
                    const endSample = Math.min(length, endEdge);

                    for (let i = Math.ceil(start); i < endSample; i++) {
                        // Short fade at note boundaries prevents clicks
                        const fade = Math.min(1, (i - start) * invFade, (endEdge - i) * invFade);
                        sound[i] += note.vol * fade * signal.edgesAt((i - start) * invSize) * gain(i) * Math.sin(phaseStep * i);
                    }
                }
                start += size;
            }
        }

        // Add white noise once in a single pass, matching math-utils.js [-1, 1] scale
        const noiseFactor = signal.getNoiseFactor();
        if (noiseFactor > 0) {
            const noiseGain = gainsOf();
            for (let i = 0; i < length; i++) {
                sound[i] += noiseFactor * noiseGain(i) * (Math.random() * 2 - 1);
            }
        }

        // Normalize both original and rebuilt audio with the same peak bound
        const maxSignal = maxNoteVolume * tracks.length;
        const volumeScale = 0.6 / Math.max(maxSignal + noiseFactor, 0.001);
        for (let i = 0; i < length; i++) {
            sound[i] = constrain(sound[i] * volumeScale, -1, 1);
        }

        return sound;
    }

    /**
     * Toggles playback for the given track ("signal" or "synthesis") over the visible time range.
     * @param {String} name Track identifier.
     * @param {*} analysis Gabor transform structure.
     */
    publicAPIs.toggle = (name, analysis) => {
        const isSame = playingName === name;
        publicAPIs.stop();
        if (!isSame) play(name, analysis, plotView.getPart("time"));
    }

    /**
     * Starts playback over the given normalized time interval.
     * @param {String} name Track identifier.
     * @param {*} analysis Gabor transform structure.
     * @param {{ from: Number, to: Number }} interval Normalized interval in [0, 1].
     */
    const play = (name, analysis, { from, to }) => {
        if (!(to > from)) return;

        playedAnalysis = analysis;
        audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
        audioContext.resume();

        const sound = publicAPIs.render(analysis, name === "synthesis", audioContext.sampleRate);
        if (sound.length === 0) return;

        const buffer = audioContext.createBuffer(1, sound.length, audioContext.sampleRate);
        buffer.copyToChannel(sound, 0);

        activePart = { from, to, seconds: buffer.duration };
        sourceNode = audioContext.createBufferSource();
        sourceNode.buffer = buffer;
        sourceNode.connect(audioContext.destination);
        sourceNode.onended = () => publicAPIs.stop();
        startTime = audioContext.currentTime + 0.03;
        sourceNode.start(startTime, activePart.from * activePart.seconds, (activePart.to - activePart.from) * activePart.seconds);

        playingName = name;
        publicAPIs.onchange(name);
        followId = requestAnimationFrame(follow);
    }

    /**
     * Stops playback, cancels the playhead animation loop, and disconnects the audio source.
     */
    publicAPIs.stop = () => {
        if (!playingName) return;

        if (followId !== null) {
            cancelAnimationFrame(followId);
            followId = null;
        }

        if (sourceNode) {
            sourceNode.onended = null;
            try {
                sourceNode.stop();
            } catch (err) {
                // Source may have already finished
            }
            sourceNode.disconnect();
            sourceNode = null;
        }

        playingName = undefined;
        publicAPIs.onchange();
        publicAPIs.onmove();
    }

    /**
     * Computes the current normalized playback position in [0, 1].
     * @returns {Number|undefined} Current position, or undefined when not playing.
     */
    const getPosition = () => {
        return playingName &&
            Math.min(activePart.to, activePart.from + Math.max(0, audioContext.currentTime - startTime) / activePart.seconds);
    }

    /**
     * Animation frame loop that updates playhead listeners while playing.
     */
    const follow = () => {
        if (!playingName) return;
        publicAPIs.onmove(getPosition());
        followId = requestAnimationFrame(follow);
    }

    // Returns public methods
    return publicAPIs;
};
