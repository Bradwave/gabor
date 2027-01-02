/**
 * Plot of the synthesized signal function f(x).
 * @param {Number} id Id of the signal plot.
 * @returns Public APIs.
 */
let synthesisPlot = function (id) {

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
     * Max amplitude of the synthesized signal.
     */
    let maxAmplitude;

    /**
     * Scale of the y (amplitude) axis.
     */
    let yScale;

    /**
     * Synthesized signal function f(x).
     */
    let synthesizedSignal;

    let showAmplitudes;

    publicAPIs.setAmplitudesVisibility = (visibility) => {
        showAmplitudes = visibility;
    }

    /**
     * Updates the plot.
     * @param {*} inputSignal Signal function f(x), 
     * @param {*} options 
     */
    publicAPIs.update = function (inputSignal) {
        // Resizes canvas
        publicAPIs.resizeCanvas();

        // Updates the signal function
        synthesizedSignal = inputSignal;

        // Length of the signal
        numPoints = synthesizedSignal.length;

        // Max amplitude of the signal
        maxAmplitude = Math.max(...synthesizedSignal);

        // Sets the scale according to the amplitude
        yScale = 0.4 / (maxAmplitude || 1);

        // Draws the plot
        publicAPIs.drawPlot();
    }

    /*_______________________________________
    |   Canvas
    */

    const plot = new plotStructure(id);
    const ctx = plot.getCtx();

    /**
     * Resize the canvas to fill the HTML canvas element.
     */
    publicAPIs.resizeCanvas = () => {
        plot.resizeCanvas();

        width = plot.getWidth();
        height = plot.getHeight();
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

        ctx.strokeStyle = themeColor("primary");
        ctx.lineWidth = .75;

        if (showAmplitudes) {
            ctx.beginPath();
            for (let i = first; i < last; i++) {
                const x = xOf(i / numPoints);
                ctx.moveTo(x, height * 0.5);
                ctx.lineTo(x, height - height * (0.5 + yScale * synthesizedSignal[i]));
            }
            ctx.stroke();
        } else {
            ctx.beginPath();
            const start = first - 1;
            ctx.moveTo(xOf(start / numPoints), height - height * (0.5 + yScale * synthesizedSignal[start]));
            for (let i = first; i < last; i++) {
                ctx.lineTo(
                    xOf(i / numPoints),
                    height - height * (0.5 + yScale * synthesizedSignal[i]));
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