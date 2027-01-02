/**
 * Complex number a + ib.
 */
class ComplexNumber {

    /**
     * Constructor for the complex number a + ib.
     * @param {Number} a Real value a.
     * @param {*} b Imaginary coefficient b.
     */
    constructor(a, b) {
        this.re = a;
        this.im = b
    }

    /**
     * Add z to the current number.
     * @param {ComplexNumber} z Number to be added.
     */
    add(z) {
        this.re += z.re;
        this.im += z.im;
    }

    /**
     * Multiply the current number by z and returns the result.
     * @param {ComplexNumber} z Complex umber to be multiplied by.
     * @returns Result of the multiplication.
     */
    multiply(z) {
        return new ComplexNumber(
            this.re * z.re - this.im * z.im,
            this.re * z.im + this.im * z.re
        );
    }

    /**
     * Scale current number by a real factor r.
     * @param {Number} r Real factor to be scaled by.
     * @returns The scaled complex number.
     */
    scale(r) {
        return new ComplexNumber(this.re * r, this.im * r);
    }

    /**
     * Divide the current number by a real number r and returns the result.
     * @param {Number} r Real number to be divided by.
     * @returns Result of the division.
     */
    divide(r) {
        return new ComplexNumber(this.re / r, this.im / r);
    }

    /**
     * Get the conjugate.
     * @returns The conjugate.
     */
    conj() {
        return new ComplexNumber(this.re, -this.im);
    }

    /**
     * Get the absolute value, that is A in A*e^(i*phi)
     * @returns The absolute value.
     */
    abs() {
        return Math.sqrt(this.re * this.re + this.im * this.im);
    }

    /**
     * Get the phase, that is phi in A*e^(i*phi)
     * @returns The phase.
     */
    phase() {
        return Math.atan2(this.im, this.re);
    }

    /**
     * Get the ral part.
     * @returns The real part.
     */
    real() {
        return this.re;
    }

}

/**
 * Gaussian window function g(x).
 * @param {*} sigma Standard deviation.
 * @param {*} mu Expected value.
 */
let gaussianWindow = function (sigma, options = []) {

    /**
     * Public methods.
     */
    let publicAPIs = {};

    /**
     * Coefficient -1 / a.
     */
    let c;

    /**
     * Sampled window.
     */
    let sampledWindow = [];

    /**
     * Duration.
     */
    let duration;

    /**
     * Time scale.
     */
    let timeScale;

    /**
     * Get the number of sampled points.
     * @returns The number of sampled points.
     */
    publicAPIs.getNumPoints = function () {
        return sampledWindow.length / 2;
    }

    /**
     * Get the sampled window.
     * @param {Number} N Number of points to be sampled.
     * @returns The sampled window.
     */
    publicAPIs.getSampled = (N = undefined) => {
        if (typeof N === 'undefined') {
            return sampledWindow;
        } else {
            return (N == sampledWindow.length) ? sampledWindow : sample(N);
        }
    }

    /**
     * Samples the window.
     * @param {Number} N Number of points to be sampled.
     * @returns The sampled window.
     */
    const sample = (N) => {
        let sampledWindow = [];
        for (let i = 0; i < 2 * N; i++) {
            sampledWindow[i] = publicAPIs.valueAt(- 2 + 2 * i / N);
        }
        return sampledWindow;
    }

    /**
     * Get value of Gaussian window g(x) for x.
     */
    publicAPIs.valueAt = (x) => {
        return Math.exp(c * Math.pow(x * duration, 2));
    }

    /**
     * Update the Gaussian window.
     * @param {Number} sigma Standard deviation.
     * @param {*} options
     */
    publicAPIs.update = (sigma, options) => {
        // Duration of the signal
        duration = options.L;

        // Time scale
        timeScale = toDefaultIfUndefined(musicManager.getTimeScale(), 1);

        c = - 1 / (2 * Math.PI * Math.pow(sigma, 2) * timeScale);

        // timeScale = toDefaultIfUndefined(musicManager.getTimeScale(), 1);
        sampledWindow = sample(toDefaultIfUndefined(options.N, publicAPIs.getNumPoints()));
    }

    // Creates the window.
    publicAPIs.update(sigma, options);

    // Returns public methods
    return publicAPIs;
}

/**
 * Musical signal f(x)
 * @param {*} inputTracks 
 * @param {*} options 
 */
let musicSignal = function (inputTracks, options = []) {

    /**
     * Random numbers from -1 to 1, one for each point and track. They stay the same until "renewNoise".
     */
    const noiseAt = (track, i) => {
        const numbers = musicSignal.noise[track] = musicSignal.noise[track] || [];
        if (numbers[i] === undefined) numbers[i] = 2 * Math.random() - 1;
        return numbers[i];
    }

    /**
     * Public methods.
     */
    let publicAPIs = {};

    /**
     * Tracks for the signal.
     */
    let tracks;

    /**
     * Frequency of the fundamental A note (in Hz).
     */
    let baseFreq;

    /**
     * Track duration.
     */
    let duration;

    /**
     * Duration of the isolated tracks.
     */
    let tracksLength = [];

    /**
     * Time scale factor.
     */
    let timeScale;

    /**
     * Power of the exponential coefficient.
     */
    let expPower;

    /**
     * Noise factor.
     */
    let noiseFactor;

    /**
     * Sampled points.
     */
    let sampledSignal = [];

    /**
     * Returns time duration of the music signal.
     */
    publicAPIs.getDuration = function () {
        return Math.max(...tracksLength);
    }

    /**
     * Returns the length of each track.
     */
    const getTracksLength = function () {
        let tracksLength = [];

        tracks.forEach((track, i) => {
            let d = 0;

            track.forEach(note => {
                d += note.d;
            })

            tracksLength[i] = d;
        });

        return tracksLength;
    }

    /**
     * Get the frequency range of the signal.
     * @returns The frequency range.
     */
    publicAPIs.getRange = function () {
        let minFreq = Infinity;
        let maxFreq = 0;

        tracks.forEach(track => {
            track.forEach(note => {
                const freq = noteToFreq(note.note, toDefaultIfUndefined(note.oct, 0));
                minFreq = freq < minFreq ? freq : minFreq;
                maxFreq = freq > maxFreq ? freq : maxFreq;
            });
        });

        return { min: minFreq, max: maxFreq };
    }

    /**
     * Get the amplitude of the signal.
     * @returns Amplitude of the signal.
     */
    publicAPIs.getAmp = function () {
        let maxPoint = 0;
        sampledSignal.forEach(point => {
            maxPoint = point > maxPoint ? point : maxPoint;
        })
        return maxPoint;
    }

    /**
     * Get the number of sampled points.
     * @returns The number of sampled points.
     */
    publicAPIs.getNumPoints = function () {
        return sampledSignal.length;
    }

    /**
     * Get the sampled version of the signal.
     * @param {Number} N Number of points to be sampled.
     * @returns The sampled signal.
     */
    publicAPIs.getSampled = (N = undefined) => {
        if (typeof N === 'undefined') {
            return sampledSignal;
        } else {
            return (N == sampledSignal.length) ? sampledSignal : sample(N)
        }
    }

    /**
     * Samples the signal.
     * @param {Number} N Number of points to be sampled.
     * @returns The sampled signal.
     */
    const sample = (N) => {
        let sampledSignal = new Array(N).fill(0);
        if (duration <= 0) return sampledSignal;

        tracks.forEach((track, j) => {
            if (track.length === 0) return;
            const trackEnd = tracksLength[j];
            let k = 0;
            let dt = 0;
            let note = track[0];
            let freq = noteToFreq(note.note, toDefaultIfUndefined(note.oct, 0));

            for (let i = 0; i < N; i++) {
                const time = (i / N) * duration;
                if (time >= trackEnd) break;

                while (dt + note.d < time && k + 1 < track.length) {
                    dt += note.d;
                    k++;
                    note = track[k];
                    freq = noteToFreq(note.note, toDefaultIfUndefined(note.oct, 0));
                }

                sampledSignal[i] += publicAPIs.edgesAt((time - dt) / note.d) * note.vol
                    * Math.sin(2 * Math.PI * freq * time)
                    + noiseFactor * noiseAt(j, i);
            }
        });

        return sampledSignal;
    }

    /**
     * Get value of the music signal f(x) for x ∈ [0, 1]. Index i is the one of the sampled point.
     */
    publicAPIs.valueAt = (x, i) => {
        let time = x * duration;

        if (time > 0 || time < duration) {
            let fx = 0;

            tracks.forEach((track, j) => {
                if (time < tracksLength[j]) {
                    let k = 0;
                    let dt = 0;

                    while (dt + track[k].d < time && k + 1 < track.length) {
                        dt += track[k].d;
                        k++;
                    };

                    const freq = noteToFreq(track[k].note, toDefaultIfUndefined(track[k].oct, 0));

                    fx += publicAPIs.edgesAt((time - dt) / track[k].d) * track[k].vol // Amplitude
                        * (Math.sin(2 * Math.PI * freq * time)) // Frequency
                        + noiseFactor * noiseAt(j, i); // Noise
                }
            });
            return fx;
        } else {
            return 0;
        }
    }

    /**
     * How a note starts and ends.
     * @param {Number} x Position in the note, from 0 to 1.
     * @returns The amplitude, from 0 to 1.
     */
    publicAPIs.edgesAt = (x) => (x < 1 / 2) ?
        Math.exp(-Math.PI * 2 * Math.pow(x - 1 / 2, 2 * expPower)) :
        Math.exp(- Math.PI * Math.pow(2 * (x - 1 / 2), 2 * expPower));

    /**
     * Get the notes, and the noise factor: the player needs them.
     */
    publicAPIs.getTracks = () => tracks;
    publicAPIs.getNoiseFactor = () => noiseFactor;
    publicAPIs.getFrequency = (note) => noteToFreq(note.note, toDefaultIfUndefined(note.oct, 0));

    /**
     * Get the frequency of a note, according to the base frequency.
     * @param {String} note Name of the note.
     * @param {Number} octave ID of the octave.
     * @returns The frequency of the note (in Hz).
     */
    const noteToFreq = (note, octave) => {
        return baseFreq * Math.pow(2, octave + 1 / 12 * musicManager.getNote(note));
    }

    /**
     * Updates the signal.
     * @param {*} options
     */
    publicAPIs.update = (inputTracks, options = []) => {
        tracks = inputTracks;

        baseFreq = toDefaultIfUndefined(options.baseFreq, 1);
        timeScale = toDefaultIfUndefined(musicManager.getTimeScale(), 1);

        tracksLength = getTracksLength();
        duration = publicAPIs.getDuration();

        expPower = toDefaultIfUndefined(options.expPower, 6);

        noiseFactor = toDefaultIfUndefined(options.noiseFactor, 0.1);

        sampledSignal = sample(toDefaultIfUndefined(options.N, 1000));
    }

    // Creates the signal.
    publicAPIs.update(inputTracks, options);

    // Returns public methods
    return publicAPIs;
}

/**
 * Numbers for the noise, for each track.
 */
musicSignal.noise = [];

musicSignal.renewNoise = () => musicSignal.noise = [];

/**
 * Gabor transform structure.
 * @param {*} inputSignal Signal function f(x).
 * @param {*} inputWindowFunction Window function g(x).
 * @param {*} options 
 * @returns Public APIs.
 */
let transformManager = function (inputSignal, inputWindowFunction, options = []) {

    /**
     * Public methods.
     */
    let publicAPIs = {};

    /**
     * Input signal f(x).
     */
    let signal;

    /**
     * Sampled points of the signal.
     */
    let sampledSignal = [];

    /**
     * Window function g(x).
     */
    let windowFunction1;

    /**
     * Second window function.
     */
    let windowFunction2;

    /**
     * Sampled points of the window.
     */
    let sampledWindow1 = [];

    /**
     * Sampled points of the second window.
     */
    let sampledWindow2 = [];

    /**
     * Columns (time) and rows (frequency) of the spectrogram. All the arrays below have one row after the other.
     */
    let columns, rows;

    /**
     * Coefficients e^(-2 * PI * t * omega) of the transform: numPoints for every row.
     */
    let cos, sin;

    /**
     * Gabor transform: with the first window, or with the product of the two. It changes with the cuts.
     */
    let re, im;

    /**
     * Absolute value of the transform, before any cut.
     */
    let wholeSpectrum;

    /**
     * Duration of the signal.
     */
    let signalDuration;

    /**
     * Padding for the frequency axis.
     */
    let padding;

    /**
     * Frequency range [min, max] of the signal.
     */
    let range;

    /**
     * Value of the frequency range of the signal.
     */
    let rangeDiff;

    /**
     * Number of sampled time points.
     */
    let numPoints;

    /**
     * Rate of sampled frequency points.
     */
    let freqRate;

    /**
     * Rate of sampled time points.
     */
    let timeRate;

    /**
     * dt increment for numerical integration.
     */
    let dt;

    /**
     * True if two windows are used, false otherwise.
     */
    let useTwoWindows;

    /**
     * Maximum spectrum value.
     */
    let maxSpectrum;

    /**
     * Maximum spectrum value before any cut.
     */
    let wholeMaxSpectrum;

    /**
     * Denoise factor;
     */
    let denoiseFactor;

    /**
     * True if the spectrogram is processed, false otherwise.
     */
    let isProcessed;

    /**
     * Get the number of sampled points of the signal and window.
     * @returns Number of sampled points.
     */
    publicAPIs.getNumPoints = function () {
        return numPoints;
    }

    /**
     * Get the time rate.
     * @returns The time rate.
     */
    publicAPIs.getTimeRate = function () {
        return timeRate;
    }

    /**
     * Get the frequency rate.
     * @returns The frequency rate.
     */
    publicAPIs.getFreqRate = function () {
        return freqRate;
    }

    /**
     * Get the signal to be transformed.
     * @returns The signal.
     */
    publicAPIs.getSignal = function () {
        return signal;
    }

    /**
     * Get the padding.
     * @returns The padding.
     */
    publicAPIs.getPadding = function () {
        return padding;
    }

    /**
     * Sets the processing status.
     * @param {Boolean} isSpectrogramProcessed True if the the spectrogram is processed.
     */
    publicAPIs.setProcessedSynthesis = function (isSpectrogramProcessed) {
        isProcessed = isSpectrogramProcessed;
    }

    /**
     * Sets what is filtered: the values under this one, from 0 to 1.
     */
    publicAPIs.setDenoiseFactor = (inputDenoiseFactor) => {
        denoiseFactor = inputDenoiseFactor;
    }

    /**
     * Sets the two windows transform status.
     * @param {Boolean} inputUseTwoWindows True if two windows are used, false otherwise.
     */
    publicAPIs.setUseTwoWindows = (inputUseTwoWindows) => {
        if (useTwoWindows === inputUseTwoWindows) return;
        useTwoWindows = inputUseTwoWindows;
        publicAPIs.updateSpectrogram();
    }

    /**
     * Updates the Gabor transform structure.
     * @param {*} inputSignal Signal function f(x).
     * @param {*} inputWindowFunction Window function g(x).
     * @param {*} options 
     */
    publicAPIs.update = function (inputSignal, inputWindowFunction, options) {
        // Updates the signal and the windows
        signal = inputSignal;
        windowFunction1 = inputWindowFunction;
        windowFunction2 = toDefaultIfUndefined(options.window2, windowFunction1);

        // Updates the duration and range of the signal
        signalDuration = signal.getDuration();
        range = signal.getRange();
        rangeDiff = range.max - range.min;

        // Updates the zoom level
        padding = toDefaultIfUndefined(options.padding, .05) * rangeDiff;

        // Updates the number of sampled points
        numPoints = toDefaultIfUndefined(options.N, 1200);
        timeRate = toDefaultIfUndefined(options.timeRate, 1);
        freqRate = toDefaultIfUndefined(options.freqRate, 1);
        dt = signalDuration / numPoints;

        // Updates the sampled signal and windows
        sampledSignal = signal.getSampled(numPoints);
        sampledWindow1 = windowFunction1.getSampled(numPoints);
        sampledWindow2 = windowFunction2.getSampled(numPoints);

        // Use two windows
        useTwoWindows = toDefaultIfUndefined(options.useTwoWindows, false);

        // Denoise factor
        denoiseFactor = toDefaultIfUndefined(options.denoiseFactor, 0.1);

        // Processing status
        isProcessed = toDefaultIfUndefined(options.isProcessed, false);

        // Updates the coefficient
        publicAPIs.updateCoefficients();

        // Updates the spectrogram
        publicAPIs.updateSpectrogram();
    }

    /**
     * Lowest frequency of the spectrogram: a little under the lowest note, and never negative.
     */
    const lowest = () => Math.max(0, range.min - Math.max(padding, .09 * (range.max + padding)));

    /**
     * Height of a frequency in the spectrogram, from 0 to 1.
     */
    publicAPIs.heightOf = (frequency) => (frequency - lowest()) / (range.max + padding);

    /**
     * Updates the pre-computed coefficients.
     */
    publicAPIs.updateCoefficients = () => {
        columns = Math.ceil(numPoints / timeRate);
        rows = Math.ceil(numPoints / freqRate);
        cos = new Float64Array(rows * numPoints);
        sin = new Float64Array(rows * numPoints);

        const baseOmega = lowest();
        const omegaScale = range.max + padding;
        for (let row = 0; row < rows; row++) {
            const omega = baseOmega + row * freqRate / numPoints * omegaScale;
            const dPhi = -2 * Math.PI * dt * omega;
            const dc = Math.cos(dPhi), ds = Math.sin(dPhi);
            let c = 1, s = 0;
            const offset = row * numPoints;
            for (let t = 0; t < numPoints; t++) {
                cos[offset + t] = c;
                sin[offset + t] = s;
                const cNext = c * dc - s * ds;
                s = s * dc + c * ds;
                c = cNext;
            }
        }
    }

    /**
     * Points between the center of a window and where it is 0.
     */
    const radii = new Map();
    const radiusOf = (sampledWindow) => {
        if (!radii.has(sampledWindow)) {
            let radius = 1;
            while (radius < numPoints && sampledWindow[numPoints + radius] > 1e-7) radius++;
            radii.set(sampledWindow, radius);
        }
        return radii.get(sampledWindow);
    }

    /**
     * Computes the Gabor transform Vgf(x, omega) for the signal f and a window g.
     * @param {*} sampledWindow Sampled window.
     * @returns Real and imaginary part.
     */
    const gaborWith = (sampledWindow) => {
        const re = new Float64Array(columns * rows), im = new Float64Array(columns * rows);
        const fRe = new Float64Array(numPoints), fIm = new Float64Array(numPoints);

        const radius = radiusOf(sampledWindow);

        for (let row = 0; row < rows; row++) {
            for (let t = 0; t < numPoints; t++) {
                fRe[t] = sampledSignal[t] * cos[row * numPoints + t];
                fIm[t] = sampledSignal[t] * sin[row * numPoints + t];
            }

            for (let column = 0; column < columns; column++) {
                const x = column * timeRate;
                const to = Math.min(numPoints, x + radius);
                let sumRe = 0, sumIm = 0;

                // Integral of coefficient * f(t) * g(t - x) * dt
                for (let t = Math.max(0, x - radius); t < to; t++) {
                    const g = sampledWindow[numPoints + t - x];
                    sumRe += fRe[t] * g;
                    sumIm += fIm[t] * g;
                }
                re[row * columns + column] = sumRe * dt;
                im[row * columns + column] = sumIm * dt;
            }
        }

        return [re, im];
    }

    /**
     * Computes a part of the spectrogram, with as many cells as the whole one: closer, there is more to see.
     * @param {*} time Part of the time { from, to }, from 0 to 1.
     * @param {*} frequency Part of the frequencies { from, to }, from 0 to 1.
     * @returns Values from 0 to 1, one row after the other.
     */
    publicAPIs.getPart = (time, frequency) => {
        const size = time.to - time.from;
        const partColumns = Math.min(columns, Math.ceil(size * numPoints));
        const values = new Float64Array(partColumns * rows);
        if (partColumns === 0) return { columns: partColumns, rows: rows, values: values };

        const fRe = new Float64Array(numPoints), fIm = new Float64Array(numPoints);
        const radius1 = radiusOf(sampledWindow1);
        const radius = useTwoWindows ? Math.max(radius1, radiusOf(sampledWindow2)) : radius1;
        const xMin = Math.min(numPoints - 1, Math.round(time.from * numPoints));
        const xMax = Math.min(numPoints - 1, Math.round((time.from + (partColumns - 1) / partColumns * size) * numPoints));
        const tStart = Math.max(0, xMin - radius);
        const tEnd = Math.min(numPoints, xMax + radius);

        const absoluteAt = (sampledWindow, x) => {
            let sumRe = 0, sumIm = 0;
            const winRadius = radiusOf(sampledWindow);
            const to = Math.min(numPoints, x + winRadius);
            for (let t = Math.max(0, x - winRadius); t < to; t++) {
                const g = sampledWindow[numPoints + t - x];
                sumRe += fRe[t] * g;
                sumIm += fIm[t] * g;
            }
            return Math.hypot(sumRe, sumIm) * dt;
        }

        const baseOmega = lowest();
        const omegaScale = range.max + padding;
        for (let row = 0; row < rows; row++) {
            const height = frequency.from + row * freqRate / numPoints * (frequency.to - frequency.from);
            const omega = baseOmega + height * omegaScale;
            const dPhi = -2 * Math.PI * dt * omega;
            const dc = Math.cos(dPhi), ds = Math.sin(dPhi);
            const phi0 = tStart * dPhi;
            let c = Math.cos(phi0), s = Math.sin(phi0);
            for (let t = tStart; t < tEnd; t++) {
                fRe[t] = sampledSignal[t] * c;
                fIm[t] = sampledSignal[t] * s;
                const cNext = c * dc - s * ds;
                s = s * dc + c * ds;
                c = cNext;
            }

            const wholeRow = Math.min(rows - 1, Math.floor(height * numPoints / freqRate));
            for (let column = 0; column < partColumns; column++) {
                const x = Math.min(numPoints - 1, Math.round((time.from + column / partColumns * size) * numPoints));
                const k = wholeRow * columns + Math.floor(x / timeRate);
                // It was cut
                if (re[k] === 0 && im[k] === 0) continue;

                let value = absoluteAt(sampledWindow1, x);
                if (useTwoWindows) value *= absoluteAt(sampledWindow2, x);
                value = Math.min(1, value / maxSpectrum);
                values[row * partColumns + column] = isProcessed && value < denoiseFactor ? 0 : value;
            }
        }

        return { columns: partColumns, rows: rows, values: values };
    }

    publicAPIs.updateSpectrogram = () => {
        [re, im] = gaborWith(sampledWindow1);

        // The product with the conjugate of the other
        if (useTwoWindows) {
            const [re2, im2] = gaborWith(sampledWindow2);
            for (let k = 0; k < re.length; k++) {
                [re[k], im[k]] = [re[k] * re2[k] + im[k] * im2[k], im[k] * re2[k] - re[k] * im2[k]];
            }
        }

        wholeSpectrum = absoluteValues();
        wholeMaxSpectrum = maxSpectrum = findMax(wholeSpectrum);
    }

    const absoluteValues = () => re.map((a, k) => Math.sqrt(a * a + im[k] * im[k]));
    const findMax = (values) => values.reduce((a, b) => Math.max(a, b), 0) || 1;

    /**
     * Fourier transform of the signal, at a row of the spectrogram.
     */
    publicAPIs.fourierAt = (row) => {
        let ft = new ComplexNumber(0, 0);

        for (let t = 0; t < numPoints; t++) {
            ft.re += sampledSignal[t] * cos[row * numPoints + t];
            ft.im += sampledSignal[t] * sin[row * numPoints + t];
        }

        return ft.divide(1 / dt);
    }

    /**
     * Get the spectrogram with values from 0 to 1, one row after the other.
     */
    publicAPIs.getScaledSpectrogram = () => {
        const values = absoluteValues();
        maxSpectrum = wholeMaxSpectrum;

        return {
            columns: columns, rows: rows,
            values: values.map(value => {
                const c = Math.min(1, value / maxSpectrum);
                return isProcessed && c < denoiseFactor ? 0 : c;
            })
        };
    }

    const getThresholdSq = () => {
        if (!isProcessed || denoiseFactor <= 0) return 0;
        const threshold = denoiseFactor * maxSpectrum;
        return threshold * threshold;
    }

    /**
     * True if a cell is part of the signal made again: not cut, and not filtered.
     */
    const isKept = (k, thresholdSq = getThresholdSq()) => {
        const magSq = re[k] * re[k] + im[k] * im[k];
        return magSq > 0 && magSq >= thresholdSq;
    }

    /**
     * How much is left of a frequency after cuts and filter, column after column: from 0 to 1.
     * @param {Number} frequency Frequency, nothing for all of them.
     */
    publicAPIs.getGains = (frequency) => {
        const center = frequency === undefined ? 0 : Math.round(publicAPIs.heightOf(frequency) * numPoints / freqRate);
        const from = frequency === undefined ? 0 : Math.max(0, center - 2);
        const to = frequency === undefined ? rows - 1 : Math.min(rows - 1, center + 2);
        const thresholdSq = getThresholdSq();

        return Float64Array.from({ length: columns }, (_, column) => {
            let left = 0, whole = 0;
            for (let row = from; row <= to; row++) {
                const k = row * columns + column;
                // Every row counts the same when they are all there: it is for the noise
                const weight = frequency === undefined ? 1 : wholeSpectrum[k];
                whole += weight;
                if (isKept(k, thresholdSq)) left += weight;
            }
            return whole > 0 ? left / whole : 1;
        });
    }

    publicAPIs.synthesizeSignal = () => {
        const synthesizedSignal = new Array(numPoints).fill(0);
        const scale = freqRate / numPoints;
        const thresholdSq = getThresholdSq();

        for (let row = 0; row < rows; row++) {
            const rowOffset = row * numPoints;
            for (let column = 0; column < columns; column++) {
                const k = row * columns + column;
                if (!isKept(k, thresholdSq)) continue;

                // Real part of the transform times e^(2 * PI * t * omega)
                const reK = re[k] * scale;
                const imK = im[k] * scale;
                const to = Math.min(numPoints, (column + 1) * timeRate);
                for (let t = column * timeRate; t < to; t++) {
                    synthesizedSignal[t] += reK * cos[rowOffset + t] + imK * sin[rowOffset + t];
                }
            }
        }

        return synthesizedSignal;
    }

    /**
     * Takes a part of the spectrogram away. Times and frequencies go from 0 to 1.
     */
    publicAPIs.cutSpectrogram = (t1, t2, omega1, omega2) => {
        const column = (t) => constrain(Math.round(t * numPoints / timeRate), 0, columns);
        const row = (omega) => constrain(Math.round(omega * numPoints / freqRate), 0, rows);

        for (let i = column(t1); i < column(t2); i++) {
            for (let j = row(omega1); j < row(omega2); j++) {
                re[j * columns + i] = im[j * columns + i] = 0;
            }
        }
    }

    // Creates the transform manager
    publicAPIs.update(inputSignal, inputWindowFunction, options);

    return publicAPIs;
}