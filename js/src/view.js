/**
 * Manages the visible time and frequency intervals across all plots.
 * Controlled via the zoom bars, touch pinch/drag gestures, or Ctrl/Cmd + mouse wheel.
 * @returns Public APIs.
 */
let plotView = new function () {

    /**
     * Public methods.
     */
    let publicAPIs = {};

    /**
     * Visible intervals along each axis, normalized to [0, 1].
     * Frequencies increase upward.
     */
    const parts = {
        time: { from: 0, to: 1 },
        frequency: { from: 0, to: 1 }
    };

    /**
     * Minimum visible span along each axis.
     */
    const minSpan = {
        time: 1 / 40,
        frequency: 1 / 12
    };

    /**
     * References to the zoom bar DOM elements for each axis.
     */
    const bars = {};

    /**
     * True while two or more pointers are active on a plot canvas.
     */
    let isPinching = false;

    /**
     * Returns whether a multi-touch pinch gesture is currently active.
     * @returns {Boolean} True if pinching, false otherwise.
     */
    publicAPIs.isPinching = () => {
        return isPinching;
    }

    /**
     * Callback invoked whenever the visible interval changes.
     */
    publicAPIs.onchange = () => { };

    /**
     * Checks whether the full [0, 1] interval is visible on an axis.
     * @param {String} axis Axis name ("time" or "frequency").
     * @returns {Boolean} True if zoomed all the way out.
     */
    publicAPIs.isWhole = (axis) => {
        return parts[axis].from === 0 && parts[axis].to === 1;
    }

    /**
     * Returns the current visible interval { from, to } for an axis.
     * @param {String} axis Axis name ("time" or "frequency").
     * @returns {{ from: Number, to: Number }} Visible interval.
     */
    publicAPIs.getPart = (axis) => {
        return parts[axis];
    }

    /**
     * Maps a normalized signal coordinate in [0, 1] to plot coordinates in [0, 1].
     * @param {String} axis Axis name ("time" or "frequency").
     * @param {Number} value Normalized signal coordinate.
     * @returns {Number} Normalized plot coordinate.
     */
    publicAPIs.toPlot = (axis, value) => {
        return (value - parts[axis].from) / (parts[axis].to - parts[axis].from);
    }

    /**
     * Maps a normalized plot coordinate in [0, 1] back to signal coordinates in [0, 1].
     * @param {String} axis Axis name ("time" or "frequency").
     * @param {Number} x Normalized plot coordinate.
     * @returns {Number} Normalized signal coordinate.
     */
    publicAPIs.fromPlot = (axis, x) => {
        return parts[axis].from + x * (parts[axis].to - parts[axis].from);
    }

    /**
     * Sets the visible interval for an axis, clamped inside [0, 1].
     * @param {String} axis Axis name ("time" or "frequency").
     * @param {Number} from Start of the interval.
     * @param {Number} to End of the interval.
     */
    publicAPIs.show = (axis, from, to) => {
        const size = constrain(to - from, minSpan[axis], 1);
        const clampedFrom = constrain(from, 0, 1 - size);
        parts[axis] = {
            from: clampedFrom,
            to: size === 1 ? 1 : clampedFrom + size
        };
        placeBar(axis);
        publicAPIs.onchange();
    }

    /**
     * Zooms an axis around a fixed plot coordinate.
     * @param {String} axis Axis name ("time" or "frequency").
     * @param {Number} anchor Normalized plot position that stays fixed.
     * @param {Number} factor Zoom factor (> 1 zooms in, < 1 zooms out).
     */
    publicAPIs.zoom = (axis, anchor, factor) => {
        const { from, to } = parts[axis];
        const size = constrain((to - from) / factor, minSpan[axis], 1);
        const fixedPoint = publicAPIs.fromPlot(axis, anchor);
        const nextFrom = fixedPoint - anchor * size;
        publicAPIs.show(axis, nextFrom, nextFrom + size);
    }

    /**
     * Pans an axis by a fraction of its currently visible span.
     * @param {String} axis Axis name ("time" or "frequency").
     * @param {Number} distance Fractional shift relative to current span.
     */
    publicAPIs.move = (axis, distance) => {
        const { from, to } = parts[axis];
        const shift = constrain(distance * (to - from), -from, 1 - to);
        if (shift) publicAPIs.show(axis, from + shift, to + shift);
    }

    /**
     * Resets both time and frequency axes to the full [0, 1] range.
     */
    publicAPIs.reset = () => {
        for (const axis in parts) {
            publicAPIs.show(axis, 0, 1);
        }
    }

    /*_______________________________________
    |   Zoom bars
    */

    /**
     * Updates the visual range indicator and ARIA text of a zoom bar.
     * @param {String} axis Axis name ("time" or "frequency").
     */
    const placeBar = (axis) => {
        const { from, to } = parts[axis];
        const { bar, range } = bars[axis];
        const [startProp, endProp] = axis === "time" ? ["left", "right"] : ["bottom", "top"];
        range.style[startProp] = from * 100 + "%";
        range.style[endProp] = (1 - to) * 100 + "%";
        bar.classList.toggle("whole", publicAPIs.isWhole(axis));
        bar.setAttribute("aria-valuetext", Math.round(from * 100) + "% - " + Math.round(to * 100) + "%");
    }

    for (const axis of ["time", "frequency"]) {
        const bar = document.getElementById(axis + "-bar");
        const range = bar.querySelector(".range");
        bars[axis] = { bar, range };

        let activeHandle = null;
        let lastPosition = 0;

        const getBarPosition = (event) => {
            const rect = bar.getBoundingClientRect();
            return axis === "time"
                ? (event.clientX - rect.left) / rect.width
                : 1 - (event.clientY - rect.top) / rect.height;
        };

        // Dragging the ends resizes the interval; dragging the middle pans it
        bar.onpointerdown = (event) => {
            lastPosition = getBarPosition(event);
            const { from, to } = parts[axis];
            const barLength = axis === "time" ? bar.offsetWidth : bar.offsetHeight;
            const edgeThreshold = Math.min(14 / Math.max(1, barLength), (to - from) / 3);
            activeHandle = lastPosition < from + edgeThreshold
                ? "from"
                : (lastPosition > to - edgeThreshold ? "to" : "middle");
            bar.setPointerCapture(event.pointerId);
            if (activeHandle !== "middle") bar.onpointermove(event);
        };

        bar.onpointermove = (event) => {
            if (!activeHandle) return;
            const currentPosition = getBarPosition(event);
            const { from, to } = parts[axis];
            if (activeHandle === "from") {
                publicAPIs.show(axis, constrain(currentPosition, 0, to - minSpan[axis]), to);
            } else if (activeHandle === "to") {
                publicAPIs.show(axis, from, constrain(currentPosition, from + minSpan[axis], 1));
            } else if (activeHandle === "middle") {
                const shift = constrain(currentPosition - lastPosition, -from, 1 - to);
                publicAPIs.show(axis, from + shift, to + shift);
            }
            lastPosition = currentPosition;
        };

        bar.onpointerup = bar.onpointercancel = bar.onlostpointercapture = () => {
            activeHandle = null;
        };

        bar.ondblclick = () => {
            publicAPIs.show(axis, 0, 1);
        };

        bar.onkeydown = (event) => {
            const isBack = event.key === "ArrowLeft" || event.key === "ArrowDown";
            const isForward = event.key === "ArrowRight" || event.key === "ArrowUp";
            if (isBack || isForward) {
                publicAPIs.move(axis, isBack ? -0.1 : 0.1);
            } else if (event.key === "+" || event.key === "-") {
                publicAPIs.zoom(axis, 0.5, event.key === "+" ? 1.25 : 0.8);
            } else {
                return;
            }
            event.preventDefault();
        };
    }

    /*_______________________________________
    |   Pointer and wheel gestures on plots
    */

    /**
     * Attaches zoom and pan gestures (wheel, pinch, and drag) to a plot canvas.
     * @param {HTMLCanvasElement} canvas Canvas of the plot.
     * @param {String[]} axes Names of the axes that can be zoomed/panned.
     * @param {Function} canDrag Returns true when single-pointer dragging should pan.
     */
    publicAPIs.addGestures = (canvas, axes, canDrag) => {
        const pointers = new Map();

        const getPointerPosition = (event) => {
            const rect = canvas.getBoundingClientRect();
            return {
                x: (event.clientX - rect.left) / rect.width,
                y: 1 - (event.clientY - rect.top) / rect.height,
                width: rect.width,
                height: rect.height
            };
        };

        const coordinateAlong = (axis, point) => {
            return axis === "time" ? point.x : point.y;
        };

        canvas.addEventListener("wheel", (event) => {
            const point = getPointerPosition(event);
            if (event.ctrlKey || event.metaKey) {
                event.preventDefault();
                const delta = constrain(event.deltaY * (event.deltaMode ? 30 : 1), -50, 50);
                const factor = Math.exp(-delta * 0.01);
                axes.forEach(axis => publicAPIs.zoom(axis, coordinateAlong(axis, point), factor));
            } else if (Math.abs(event.deltaX) > Math.abs(event.deltaY) && !publicAPIs.isWhole("time")) {
                event.preventDefault();
                publicAPIs.move("time", event.deltaX / point.width);
            }
        }, { passive: false });

        canvas.addEventListener("pointerdown", (event) => {
            try {
                canvas.setPointerCapture(event.pointerId);
            } catch (err) {
                // Pointer capture may fail for synthetic or inactive pointers
            }
            pointers.set(event.pointerId, getPointerPosition(event));
            isPinching = pointers.size > 1;
        });

        canvas.addEventListener("pointermove", (event) => {
            const previous = pointers.get(event.pointerId);
            if (!previous) return;
            const current = getPointerPosition(event);

            if (pointers.size === 1) {
                if (canDrag()) {
                    axes.forEach(axis => {
                        publicAPIs.move(axis, coordinateAlong(axis, previous) - coordinateAlong(axis, current));
                    });
                }
            } else {
                const otherEntry = [...pointers].find(([id]) => id !== event.pointerId);
                if (otherEntry) {
                    const other = otherEntry[1];
                    axes.forEach(axis => {
                        const prevCoord = coordinateAlong(axis, previous);
                        const currCoord = coordinateAlong(axis, current);
                        const anchorCoord = coordinateAlong(axis, other);
                        // Ignore pinch deltas when fingers are too close along this axis
                        if (Math.abs(prevCoord - anchorCoord) > 0.08 && Math.abs(currCoord - anchorCoord) > 0.08) {
                            publicAPIs.zoom(axis, anchorCoord, Math.abs((currCoord - anchorCoord) / (prevCoord - anchorCoord)));
                        }
                    });
                }
            }
            pointers.set(event.pointerId, current);
        });

        const releasePointer = (event) => {
            pointers.delete(event.pointerId);
            if (pointers.size === 0) isPinching = false;
        };

        canvas.addEventListener("pointerup", releasePointer);
        canvas.addEventListener("pointercancel", releasePointer);
        canvas.addEventListener("lostpointercapture", releasePointer);
    }

    // Returns public methods
    return publicAPIs;
};
