/**
 * Plot of the window function g(x).
 * @param {Number} idNumber Id of the signal plot.
 * @returns Public APIs.
 */
let windowPlot = function (idNumber) {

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
     * Number of sample points;
     */
    let numPoints;

    /**
     * Scale of the y (amplitude) axis.
     */
    let yScale;

    /**
     * Window function g(x).
     */
    let windowFunction;

    /**
     * Second window function.
     */
    let windowFunction2;

    /**
     * True if two windows are used, false otherwise.
     */
    let useTwoWindows;

    /**
     * Sampled window function.
     */
    let sampledWindow;

    /**
     * Sampled second window function.
     */
    let sampledWindow2

    /**
     * Signal function.
     */
    let signal;

    /**
     * Sampled signal function.
     */
    let sampledSignal;

    let showAmplitudes;

    let showSignal;

    let showWindow1;

    let showWindow2;

    /**
     * Window function position on the time axis.
     */
    let windowPositions = [0.5, 0.5];

    publicAPIs.resetWindowPositions = () => {
        windowPositions = [0.5, 0.5];
        publicAPIs.drawPlot();
    }

    publicAPIs.setAmplitudesVisibility = (visibility) => {
        showAmplitudes = visibility;
    }


    publicAPIs.setSignalVisibility = (visibility) => {
        showSignal = visibility;
    }

    publicAPIs.setWindow1Visibility = (visibility) => {
        showWindow1 = visibility;
    }

    publicAPIs.setWindow2Visibility = (visibility) => {
        showWindow2 = visibility;
    }

    /**
     * Updates the plot.
     * @param {*} inputWindowFunction Window function g(x).
     * @param {*} options 
     */
    publicAPIs.update = function (inputWindowFunction, options) {
        // Resizes canvas
        publicAPIs.resizeCanvas();

        // Updates window function
        windowFunction = inputWindowFunction;

        // Updates the second window if present
        useTwoWindows = toDefaultIfUndefined(options.useTwoWindows, false);
        if (useTwoWindows) windowFunction2 = toDefaultIfUndefined(options.window2,
            new gaussianWindow(1,
                { N: windowFunction.getNumPoints() }
            )
        );

        // Updates signal if present
        showSignal = typeof options.signal === 'undefined' ? false : true;
        if (showSignal) signal = options.signal;

        // Updates the number of sampled points
        if (typeof options.N === 'undefined') {
            // Updates when "N" is not specified
            numPoints = windowFunction.getNumPoints();
        } else {
            // Updates "N" when specified
            numPoints = options.N;
        }

        // Updates sampled window
        sampledWindow = windowFunction.getSampled(numPoints);
        // Updates second sampled window if present
        if (useTwoWindows) sampledWindow2 = windowFunction2.getSampled(numPoints);
        // Updates signal if present
        if (showSignal) sampledSignal = signal.getSampled(numPoints);

        // Sets the scale according to the amplitude
        yScale = showSignal ? toDefaultIfUndefined(options.yScale, 0.4 / signal.getAmp()) : 0.8;

        showSignal = options.showSignal;
        showAmplitudes = options.showAmplitudes;

        showWindow1 = options.showWindow1, true;
        showWindow2 = options.showWindow2, false;

        // Draws the plot
        publicAPIs.drawPlot();
    }

    /*_______________________________________
    |   HTML elements
    */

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
    }

    // Moves the position of the window

    /**
     * True if the windows are being move, false otherwise.
     */
    let movingWindow = false;

    // With the mouse, a finger or a pen
    plot.getCanvas().onpointerdown = (e) => {
        if (plotView.isPinching()) return;
        movingWindow = true;
        plot.getCanvas().setPointerCapture(e.pointerId);
        moveWindow(e);
    }

    plot.getCanvas().onpointermove = (e) => {
        if (movingWindow && !plotView.isPinching()) {
            moveWindow(e);
        }
    }

    plot.getCanvas().onpointerup = plot.getCanvas().onpointercancel = () => {
        movingWindow = false;
    }

    /**
     * Move the position of the windows.
     * @param {*} e Event.
     */
    const moveWindow = (e) => {
        const rect = e.target.getBoundingClientRect();
        // x position within the element
        const x = e.clientX - rect.left;
        // Position in the signal
        const currentPosition = constrain(plotView.fromPlot("time", constrain((x * dpi) / width, 0, 1)), 0, 1);

        if (plotsManager.isWindowMovable(0)) windowPositions[0] = currentPosition;
        if (plotsManager.isWindowMovable(1) && useTwoWindows) windowPositions[1] = currentPosition;

        // Draws plot
        publicAPIs.drawPlot();
    }

    /**
     * Draws the plot.
     */
    publicAPIs.drawPlot = () => {
        // Clears the canvas
        ctx.clearRect(0, 0, width, height);

        publicAPIs.clearPlot();

        // Only the part that is shown
        const { from, to } = plotView.getPart("time");
        const first = Math.max(1, Math.floor(from * numPoints)), last = Math.min(numPoints, Math.ceil(to * numPoints) + 1);
        const xOf = (time) => plotView.toPlot("time", time) * width;

        const start = first - 1;

        // Draws the signal
        if (showSignal) {
            ctx.lineWidth = .75;
            ctx.strokeStyle = themeColor("primary");
            ctx.globalAlpha = (showWindow1 || showWindow2) ? .3 : .75;

            if (showAmplitudes) {
                ctx.beginPath();
                for (let i = first; i < last; i++) {
                    const x = xOf(i / numPoints);
                    ctx.moveTo(x, height * 0.5);
                    ctx.lineTo(x, height - height * (0.5 + yScale * sampledSignal[i]));
                }
                ctx.stroke();
            } else {
                ctx.beginPath();
                ctx.moveTo(xOf(start / numPoints), height - height * (0.5 + yScale * sampledSignal[start]));
                for (let i = first; i < last; i++) {
                    ctx.lineTo(
                        xOf(i / numPoints),
                        height - height * (0.5 + yScale * sampledSignal[i]));
                }
                ctx.stroke();
            }
        }

        ctx.globalAlpha = 1;

        const offset1 = numPoints - Math.round(windowPositions[0] * numPoints);
        const offset2 = numPoints - Math.round(windowPositions[1] * numPoints);

        // Draws the second window if present
        if (useTwoWindows && showWindow2) {
            ctx.strokeStyle = themeColor("window-2-signal");
            ctx.lineWidth = 1;

            ctx.beginPath();
            ctx.moveTo(xOf(start / numPoints), height * (0.5 - yScale * sampledWindow2[offset2 + start] * sampledSignal[start]));
            for (let i = first; i < last; i++) {
                const w = sampledWindow2[offset2 + i];
                ctx.lineTo(
                    xOf(i / numPoints),
                    height * (0.5 - yScale * w * sampledSignal[i])
                );
            }
            ctx.stroke();
        }

        if (showWindow1) {
            ctx.strokeStyle = themeColor("window-signal");
            ctx.lineWidth = 1;

            ctx.beginPath();
            ctx.moveTo(xOf(start / numPoints), height * (0.5 - yScale * sampledWindow[offset1 + start] * sampledSignal[start]));
            for (let i = first; i < last; i++) {
                const w = sampledWindow[offset1 + i];
                ctx.lineTo(
                    xOf(i / numPoints),
                    height * (0.5 - yScale * w * sampledSignal[i])
                );
            }
            ctx.stroke();
        }

        // Draws the second window if present
        if (useTwoWindows && showWindow2) {
            ctx.strokeStyle = themeColor("window-2");
            ctx.lineWidth = 1.15;

            ctx.beginPath();
            ctx.setLineDash([5, 5]);
            ctx.moveTo(xOf(windowPositions[1]), 0);
            ctx.lineTo(xOf(windowPositions[1]), height);
            ctx.stroke();

            ctx.beginPath();
            ctx.setLineDash([]);
            ctx.moveTo(xOf(start / numPoints), height * (0.5 - 0.4 * sampledWindow2[offset2 + start]));
            for (let i = first; i < last; i++) {
                const w = sampledWindow2[offset2 + i];
                ctx.lineTo(
                    xOf(i / numPoints),
                    height * (0.5 - 0.4 * w)
                );
            }
            ctx.stroke();
        }

        // Draws the window
        if (showWindow1) {
            ctx.strokeStyle = themeColor("window");
            ctx.lineWidth = 1.25;

            ctx.beginPath();
            ctx.setLineDash([5, 5]);
            ctx.moveTo(xOf(windowPositions[0]), 0);
            ctx.lineTo(xOf(windowPositions[0]), height);
            ctx.stroke();

            ctx.beginPath();
            ctx.setLineDash([]);
            ctx.moveTo(xOf(start / numPoints), height * (0.5 - 0.4 * sampledWindow[offset1 + start]));
            for (let i = first; i < last; i++) {
                const w = sampledWindow[offset1 + i];
                ctx.lineTo(
                    xOf(i / numPoints),
                    height * (0.5 - 0.4 * w)
                );
            }
            ctx.stroke();
        }
    }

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

    // Returns public methods
    return publicAPIs;
}