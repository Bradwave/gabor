/**
 * Plot of the Gabor transform.
 * @param {Number} idNumber Id of the transform plot.
 * @param {*} inputGaborTransform Transform manager.
 * @param {*} options Input options.
 * @returns Public APIs.
 */
let gaborPlot = function (idNumber, inputGaborTransform, options = []) {

    /**
     * Public methods.
     */
    let publicAPIs = {};

    /*_______________________________________
    |   Resizing variables
    */

    /**
     * Width of the plot.
     */
    let width;

    /**
     * Height of the plot.
     */
    let height;

    /*_______________________________________
    |   General variables
    */

    /**
     * Number of sampled time points in the Gabor transform.
     */
    let numPoints;

    /**
    * Rate of sampled time points.
    */
    let timeRate

    /**
     * Rate of sampled frequency points.
     */
    let freqRate;

    /**
     * Width of a plot cell.
     */
    let cellWidth;

    /**
     * Height of a plot cell.
     */
    let cellHeight;

    /**
     * Gabor transform structure.
     */
    let gaborTransform;

    /**
     * Sampled and scaled spectrogram.
     */
    let scaledSpectrogram;

    /**
     * True if two windows are used, false otherwise.
     */
    let useTwoWindows;

    /**
     * True if the the spectrogram is editable, false otherwise.
     */
    let isEditable;

    /**
     * Selection element div.
     */
    let selectionArea;

    /**
     * Updates the plot.
     * @param {*} inputSignal Signal function f(x).
     * @param {*} inputWindowFunction Window function g(x).
     * @param {*} options 
     */
    publicAPIs.updatePlot = (inputGaborTransform, options) => {
        // Sets the time and frequency sample rate
        timeRate = toDefaultIfUndefined(options.timeRate, 8);
        freqRate = toDefaultIfUndefined(options.freqRate, 12);

        // Sets the Gabor transform
        gaborTransform = inputGaborTransform;

        // Get number of time points
        numPoints = gaborTransform.getNumPoints();

        // Sets the Gabor transform if the second window is present
        useTwoWindows = toDefaultIfUndefined(options.useTwoWindows, false);
        gaborTransform.setUseTwoWindows(useTwoWindows);

        isEditable = toDefaultIfUndefined(options.isEditable, false);
        selectionArea = options.selectionArea;
    }

    // Creates the plot
    publicAPIs.updatePlot(inputGaborTransform, options);

    /**
     * Sets the visibility of the processed spectrogram.
     * @param {Boolean} showProcessed True if the processed spectrogram is visible, false otherwise.
     */
    publicAPIs.setProcessedVisibility = (showProcessed) => {
        gaborTransform.setProcessedSynthesis(showProcessed);
        publicAPIs.renew();
    }

    publicAPIs.setEditable = (isSpectrogramEditable) => {
        isEditable = isSpectrogramEditable;
    }

    /*_______________________________________
    |   Canvas
    */

    const plot = new plotStructure(idNumber, { alpha: false });
    const ctx = plot.getCtx();

    /**
     * Resize the canvas to fill the HTML canvas element.
     */
    publicAPIs.resizeCanvas = () => {
        plot.resizeCanvas();

        width = plot.getWidth();
        height = plot.getHeight();

        cellWidth = width / numPoints;
        cellHeight = height / numPoints;
    }

    /*_______________________________________
    |   Selection
    */

    /**
     * Selected part: two times and two frequencies, from 0 to 1. It stays on the same notes with any zoom.
     */
    let selection = null;

    /**
     * True while it is being drawn.
     */
    let isSelecting = false;

    /**
     * Time and frequency of a position, never outside of the plot.
     */
    const positionOf = (e) => {
        const rect = plot.getCanvas().getBoundingClientRect();
        return [
            plotView.fromPlot("time", constrain((e.clientX - rect.left) / rect.width, 0, 1)),
            plotView.fromPlot("frequency", constrain(1 - (e.clientY - rect.top) / rect.height, 0, 1))
        ];
    }

    /**
     * Places the rectangle on the plot, or hides it.
     */
    const showSelection = () => {
        const isVisible = selection !== null && (!isSelecting || selection.hasMoved);
        selectionArea.style.opacity = isVisible ? 1 : 0;
        selectionArea.style.visibility = isVisible ? "visible" : "hidden";
        if (!isVisible) return;

        const inside = (axis, a, b) => [Math.min(a, b), Math.max(a, b)].map(v => constrain(plotView.toPlot(axis, v), 0, 1));
        const [left, right] = inside("time", ...selection.times);
        const [bottom, top] = inside("frequency", ...selection.frequencies);
        selectionArea.style.left = left * 100 + "%";
        selectionArea.style.width = (right - left) * 100 + "%";
        selectionArea.style.top = (1 - top) * 100 + "%";
        selectionArea.style.height = (top - bottom) * 100 + "%";
    }

    const select = (newSelection) => {
        selection = newSelection;
        showSelection();
        plotsManager.setCuttable(selection !== null && !isSelecting);
    }

    // With the mouse, a finger or a pen
    plot.getCanvas().onpointerdown = (e) => {
        if (!isEditable) return;
        // Two fingers are for the zoom
        isSelecting = !plotView.isPinching();
        if (!isSelecting) return select(null);

        plot.getCanvas().setPointerCapture(e.pointerId);
        const [time, frequency] = positionOf(e);
        select({ times: [time, time], frequencies: [frequency, frequency], start: [e.clientX, e.clientY], hasMoved: false });
    }

    plot.getCanvas().onpointermove = (e) => {
        if (!isSelecting) return;
        const [time, frequency] = positionOf(e);
        selection.times[1] = time;
        selection.frequencies[1] = frequency;
        if (Math.hypot(e.clientX - selection.start[0], e.clientY - selection.start[1]) > 3) selection.hasMoved = true;
        showSelection();
    }

    plot.getCanvas().onpointerup = plot.getCanvas().onpointercancel = () => {
        if (!isSelecting) return;
        isSelecting = false;
        // A press without moving takes the selection away
        select(selection.hasMoved ? selection : null);
    }

    // A new spectrogram starts with nothing selected
    select(null);

    publicAPIs.cutArea = () => {
        if (!selection) return;
        const { times, frequencies } = selection;
        gaborTransform.cutSpectrogram(Math.min(...times), Math.max(...times), Math.min(...frequencies), Math.max(...frequencies));
        select(null);
        publicAPIs.renew();
    }

    /*_______________________________________
    |   Drawing
    */

    /**
     * Small picture with one point for each cell: of the whole spectrogram, and of the part that is shown.
     */
    const wholePicture = document.createElement("canvas"), partPicture = document.createElement("canvas");

    /**
     * Part of the last detailed picture, and the wait before a new one.
     */
    let detailed = null;
    let waiting;

    const isLittleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

    const parseRgb = (color) => {
        if (color.startsWith("#")) {
            const hex = color.slice(1);
            if (hex.length === 3) {
                return [
                    parseInt(hex[0] + hex[0], 16),
                    parseInt(hex[1] + hex[1], 16),
                    parseInt(hex[2] + hex[2], 16)
                ];
            }
            if (hex.length >= 6) {
                return [
                    parseInt(hex.slice(0, 2), 16),
                    parseInt(hex.slice(2, 4), 16),
                    parseInt(hex.slice(4, 6), 16)
                ];
            }
        }
        const match = color.match(/rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)/);
        if (match) return [+match[1], +match[2], +match[3]];
        return [0, 0, 0];
    }

    const paint = (picture, { columns, rows, values }) => {
        picture.width = columns;
        picture.height = rows;
        const pictureCtx = picture.getContext("2d");
        const image = pictureCtx.createImageData(columns, rows);
        const pixels = new Uint32Array(image.data.buffer);

        // From the background to the ink
        const [fromR, fromG, fromB] = parseRgb(themeColor("background"));
        const [toR, toG, toB] = parseRgb(themeColor("primary"));
        const dR = toR - fromR, dG = toG - fromG, dB = toB - fromB;

        for (let row = 0; row < rows; row++) {
            const srcOffset = row * columns;
            // The first row is the lowest
            const dstOffset = (rows - 1 - row) * columns;
            for (let col = 0; col < columns; col++) {
                const v = values[srcOffset + col];
                const r = (fromR + v * dR + 0.5) | 0;
                const g = (fromG + v * dG + 0.5) | 0;
                const b = (fromB + v * dB + 0.5) | 0;
                pixels[dstOffset + col] = isLittleEndian
                    ? (255 << 24) | (b << 16) | (g << 8) | r
                    : (r << 24) | (g << 16) | (b << 8) | 255;
            }
        }
        pictureCtx.putImageData(image, 0, 0);
    }

    /**
     * After a change of the colors, without computing the values again.
     */
    publicAPIs.repaint = () => {
        if (!scaledSpectrogram) return;
        paint(wholePicture, scaledSpectrogram);
        detailed = null;
    }

    /**
     * After a change of the values.
     */
    publicAPIs.renew = () => {
        scaledSpectrogram = gaborTransform.getScaledSpectrogram();
        publicAPIs.repaint();
    }

    /**
     * Draws the plot.
     */
    publicAPIs.drawPlot = () => {
        clearTimeout(waiting);
        publicAPIs.clearPlot();
        showSelection();

        const time = plotView.getPart("time"), frequency = plotView.getPart("frequency");
        const isWhole = plotView.isWhole("time") && plotView.isWhole("frequency");
        ctx.imageSmoothingEnabled = false;

        if (!isWhole && detailed && detailed.time === time && detailed.frequency === frequency) {
            ctx.drawImage(partPicture, 0, height - partPicture.height * cellHeight * freqRate, width, partPicture.height * cellHeight * freqRate);
            return;
        }

        const xScale = 1 / (time.to - time.from), yScale = 1 / (frequency.to - frequency.from);
        const pictureHeight = scaledSpectrogram.rows * freqRate * cellHeight * yScale;
        ctx.drawImage(wholePicture,
            plotView.toPlot("time", 0) * width, height - plotView.toPlot("frequency", 0) * height - pictureHeight,
            scaledSpectrogram.columns * timeRate * cellWidth * xScale, pictureHeight);

        // When the zoom stops, the part that is shown is computed again with smaller cells
        if (!isWhole) waiting = setTimeout(() => {
            paint(partPicture, gaborTransform.getPart(time, frequency));
            detailed = { time, frequency };
            publicAPIs.drawPlot();
        }, 120);
    }

    /**
     * Forgets what it was waiting for: another plot takes its place.
     */
    publicAPIs.leave = () => clearTimeout(waiting);

    /**
     * Clears the plot.
     */
    publicAPIs.clearPlot = () => {
        ctx.fillStyle = themeColor("background");

        ctx.beginPath();
        ctx.rect(0, 0, width, height);
        ctx.fill();
        ctx.closePath();
    }

    publicAPIs.renew();
    publicAPIs.resizeCanvas();
    publicAPIs.drawPlot();

    // Returns public methods
    return publicAPIs;
}