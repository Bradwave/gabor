/**
 * Color of the present theme, from the CSS.
 * @param {String} name Name of the CSS variable, without "--".
 * @returns The color.
 */
const themeColors = new Map();
const themeColor = (name) => {
    if (!themeColors.has(name)) {
        themeColors.set(name, getComputedStyle(document.documentElement).getPropertyValue("--" + name).trim());
    }
    return themeColors.get(name);
};
window.addEventListener("themechange", () => themeColors.clear());

 /**
  * General plot structure.
  * @param {Number} id 
  * @returns Public APIs.
  */
 let plotStructure = function (id, options = []) {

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
    |   Canvas
    */

    const canvas = document.getElementById("canvas-" + id);
    const ctx = canvas.getContext('2d', options);

    /**
     * Resize the canvas to fill the HTML canvas element.
     */
    publicAPIs.resizeCanvas = () => {
        // Sets the canvas width and height based on the dpi resolution of the page
        const styleWidth = +getComputedStyle(canvas).getPropertyValue("width").slice(0, -2);
        const styleHeight = +getComputedStyle(canvas).getPropertyValue("height").slice(0, -2);
        canvas.setAttribute('height', Math.round(styleHeight * dpi));
        canvas.setAttribute('width', Math.round(styleWidth * dpi));

        // All of its pixels: computed again from the page they could be one less, and a black line would be left at the end
        width = canvas.width;
        height = canvas.height;
    }

    /**
     * Get the HTML canvas element.
     * @returns HTML canvas element.
     */
    publicAPIs.getCanvas = function () {
        return canvas;
    }

    /**
     * Get the canvas 2d context.
     * @returns 2D context.
     */
    publicAPIs.getCtx = function () {
        return ctx;
    }

    /**
     * Get the canvas width.
     * @returns Canvas width.
     */
    publicAPIs.getWidth = function () {
        return width;
    }

    /**
     * Get the canvas height.
     * @returns Canvas height.
     */
    publicAPIs.getHeight = function () {
        return height;
    }

    // Returns public methods
    return publicAPIs;
}