/**
 * Plays the signal, or the one made again from the spectrogram: what is cut or filtered is not heard.
 * In the plots the notes are far slower than sounds: here the first "a" has 220 Hz, and the tempo says how long they last.
 */
const player = new function () {

    const A = 220;

    /**
     * Seconds for a note of length 1.
     */
    let seconds = .5;

    /**
     * Sets how many notes of length 1 there are in a minute. What is playing goes on from where it is.
     */
    this.setTempo = (tempo) => {
        if (seconds === 60 / tempo) return;
        const name = playing, position = getPosition();
        this.stop();
        seconds = 60 / tempo;
        if (name) play(name, played, { from: position, to: part.to });
    }

    /**
     * Gabor transform structure of what is playing.
     */
    let played;

    let context;
    let source;

    /**
     * Name of what is playing, and the time when it started.
     */
    let playing, startTime, part;

    /**
     * Called with the position in the signal, from 0 to 1, while it plays. With nothing when it stops.
     */
    this.onmove = () => { };

    /**
     * Called with the name of what is playing, or nothing.
     */
    this.onchange = () => { };

    this.getPlaying = () => playing;

    /**
     * Computes the sound.
     * @param {*} analysis Gabor transform structure, with its signal.
     * @param {Boolean} isMadeAgain True for the signal made again from the spectrogram.
     * @param {Number} rate Samples for every second.
     */
    this.render = (analysis, isMadeAgain, rate) => {
        const signal = analysis.getSignal();
        const timeScale = musicManager.getTimeScale();
        const length = Math.ceil(signal.getDuration() / timeScale * seconds * rate);
        const sound = new Float32Array(length);

        // The gains have one value for each column of the spectrogram
        const gainsOf = (frequency) => {
            if (!isMadeAgain) return () => 1;
            const gains = analysis.getGains(frequency);
            return (i) => {
                const x = i / length * (gains.length - 1), k = Math.floor(x);
                return gains[k] + (x - k) * ((gains[k + 1] ?? gains[k]) - gains[k]);
            };
        };
        const noiseGain = gainsOf();

        signal.getTracks().forEach(track => {
            let start = 0;
            track.forEach(note => {
                const size = note.d / timeScale * seconds * rate;
                const frequency = signal.getFrequency(note);
                const gain = note.vol > 0 ? gainsOf(frequency) : () => 0;
                const step = 2 * Math.PI * frequency * A / rate;

                for (let i = Math.ceil(start); i < Math.min(length, start + size); i++) {
                    // Without a short fade every note would click
                    const fade = Math.min(1, (i - start) / (.006 * rate), (start + size - i) / (.006 * rate));
                    sound[i] += note.vol * fade * signal.edgesAt((i - start) / size) * gain(i) * Math.sin(step * i)
                        + signal.getNoiseFactor() * noiseGain(i) * (Math.random() - .5);
                }
                start += size;
            });
        });

        // The two sounds have the same volume, or what is taken away would come back louder
        const most = Math.max(...signal.getTracks().map(track => Math.max(...track.map(note => note.vol)))) * signal.getTracks().length;
        const volume = .6 / Math.max(most + signal.getNoiseFactor(), .001);
        for (let i = 0; i < length; i++) sound[i] = constrain(sound[i] * volume, -1, 1);
        return sound;
    }

    /**
     * Plays the part that is shown in the plots, or stops.
     */
    this.toggle = (name, analysis) => {
        const isSame = playing === name;
        this.stop();
        if (!isSame) play(name, analysis, plotView.getPart("time"));
    }

    const play = (name, analysis, { from, to }) => {
        played = analysis;
        context = context || new (window.AudioContext || window.webkitAudioContext)();
        context.resume();

        const sound = this.render(analysis, name === "synthesis", context.sampleRate);
        const buffer = context.createBuffer(1, sound.length, context.sampleRate);
        buffer.copyToChannel(sound, 0);

        part = { from, to, seconds: buffer.duration };
        source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        source.onended = () => this.stop();
        startTime = context.currentTime + .03;
        source.start(startTime, part.from * part.seconds, (part.to - part.from) * part.seconds);

        playing = name;
        this.onchange(name);
        requestAnimationFrame(follow);
    }

    this.stop = () => {
        if (!playing) return;
        source.onended = null;
        source.stop();
        playing = undefined;
        this.onchange();
        this.onmove();
    }

    /**
     * Position in the signal, from 0 to 1.
     */
    const getPosition = () => playing &&
        Math.min(part.to, part.from + Math.max(0, context.currentTime - startTime) / part.seconds);

    const follow = () => {
        if (!playing) return;
        this.onmove(getPosition());
        requestAnimationFrame(follow);
    }
}
