/**
 * The part of the plots that is shown: of the time, for all of them, and of the frequencies.
 * It changes with the two bars, with two fingers, or with the wheel and ctrl.
 */
const plotView = new function () {

    /**
     * Shown parts, from 0 to 1. The frequencies go up.
     */
    const parts = { time: { from: 0, to: 1 }, frequency: { from: 0, to: 1 } };

    /**
     * Smallest part that can be shown.
     */
    const least = { time: 1 / 40, frequency: 1 / 12 };

    const bars = {};

    /**
     * True while two fingers are on a plot: what is done with one has to wait.
     */
    let isPinching = false;

    this.isPinching = () => isPinching;

    /**
     * Called when something changes.
     */
    this.onchange = () => { };

    /**
     * True if everything is shown.
     */
    this.isWhole = (axis) => parts[axis].from === 0 && parts[axis].to === 1;

    this.getPart = (axis) => parts[axis];

    /**
     * From the signal to the plot, and the other way around. All of them go from 0 to 1.
     */
    this.toPlot = (axis, value) => (value - parts[axis].from) / (parts[axis].to - parts[axis].from);
    this.fromPlot = (axis, x) => parts[axis].from + x * (parts[axis].to - parts[axis].from);

    /**
     * Shows a part, moved inside if it goes out.
     */
    this.show = (axis, from, to) => {
        const size = constrain(to - from, least[axis], 1);
        from = constrain(from, 0, 1 - size);
        parts[axis] = { from: from, to: size === 1 ? 1 : from + size };
        placeBar(axis);
        this.onchange();
    }

    /**
     * Zooms around a position of the plot, which stays where it is.
     */
    this.zoom = (axis, x, factor) => {
        const { from, to } = parts[axis];
        const size = constrain((to - from) / factor, least[axis], 1);
        const still = this.fromPlot(axis, x);
        this.show(axis, still - x * size, still - x * size + size);
    }

    this.move = (axis, distance) => {
        const { from, to } = parts[axis];
        const shift = constrain(distance * (to - from), -from, 1 - to);
        if (shift) this.show(axis, from + shift, to + shift);
    }

    this.reset = () => {
        for (const axis in parts) this.show(axis, 0, 1);
    }

    /*_______________________________________
    |   Bars
    */

    const placeBar = (axis) => {
        const { from, to } = parts[axis];
        const { bar, range } = bars[axis];
        const [start, end] = axis === "time" ? ["left", "right"] : ["bottom", "top"];
        range.style[start] = from * 100 + "%";
        range.style[end] = (1 - to) * 100 + "%";
        bar.classList.toggle("whole", this.isWhole(axis));
        bar.setAttribute("aria-valuetext", Math.round(from * 100) + "% - " + Math.round(to * 100) + "%");
    }

    for (const axis of ["time", "frequency"]) {
        const bar = document.getElementById(axis + "-bar");
        const range = bar.querySelector(".range");
        bars[axis] = { bar, range };

        let held, last;
        const position = (e) => {
            const r = bar.getBoundingClientRect();
            return axis === "time" ? (e.clientX - r.left) / r.width : 1 - (e.clientY - r.top) / r.height;
        }

        // The ends change how much is shown, the middle moves it
        bar.onpointerdown = (e) => {
            last = position(e);
            const { from, to } = parts[axis];
            const length = axis === "time" ? bar.offsetWidth : bar.offsetHeight;
            const near = Math.min(14 / length, (to - from) / 3);
            held = last < from + near ? "from" : (last > to - near ? "to" : "middle");
            bar.setPointerCapture(e.pointerId);
            if (held !== "middle") bar.onpointermove(e);
        }

        bar.onpointermove = (e) => {
            if (!held) return;
            const now = position(e), { from, to } = parts[axis];
            if (held === "from") this.show(axis, constrain(now, 0, to - least[axis]), to);
            if (held === "to") this.show(axis, from, constrain(now, from + least[axis], 1));
            if (held === "middle") {
                const shift = constrain(now - last, -from, 1 - to);
                this.show(axis, from + shift, to + shift);
            }
            last = now;
        }

        bar.onpointerup = bar.onpointercancel = () => held = null;
        bar.ondblclick = () => this.show(axis, 0, 1);

        bar.onkeydown = (e) => {
            const back = ["ArrowLeft", "ArrowDown"].includes(e.key), on = ["ArrowRight", "ArrowUp"].includes(e.key);
            if (back || on) this.move(axis, back ? -.1 : .1);
            else if (e.key === "+" || e.key === "-") this.zoom(axis, .5, e.key === "+" ? 1.25 : .8);
            else return;
            e.preventDefault();
        }
    }

    /*_______________________________________
    |   Fingers and wheel, on the plots
    */

    /**
     * @param {*} canvas Canvas of the plot.
     * @param {Array} axes Names of what can be zoomed.
     * @param {Function} canDrag True if one finger, or the mouse, moves the plot.
     */
    this.addGestures = (canvas, axes, canDrag) => {
        const pointers = new Map();
        const place = (e) => {
            const r = canvas.getBoundingClientRect();
            return { x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height, width: r.width, height: r.height };
        }
        const along = (axis, p) => axis === "time" ? p.x : p.y;

        canvas.addEventListener("wheel", (e) => {
            const p = place(e);
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                const factor = Math.exp(-constrain(e.deltaY * (e.deltaMode ? 30 : 1), -50, 50) * .01);
                axes.forEach(axis => this.zoom(axis, along(axis, p), factor));
            } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !this.isWhole("time")) {
                e.preventDefault();
                this.move("time", e.deltaX / p.width);
            }
        }, { passive: false });

        canvas.addEventListener("pointerdown", (e) => {
            pointers.set(e.pointerId, place(e));
            isPinching = pointers.size > 1;
        });

        canvas.addEventListener("pointermove", (e) => {
            const before = pointers.get(e.pointerId);
            if (!before) return;
            const now = place(e);

            if (pointers.size === 1) {
                if (canDrag()) axes.forEach(axis => this.move(axis, along(axis, before) - along(axis, now)));
            } else {
                const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
                axes.forEach(axis => {
                    const [a, b, c] = [along(axis, before), along(axis, now), along(axis, other)];
                    // Too close to tell the distance
                    if (Math.abs(a - c) > .08 && Math.abs(b - c) > .08) this.zoom(axis, c, Math.abs((b - c) / (a - c)));
                });
            }
            pointers.set(e.pointerId, now);
        });

        const release = (e) => {
            pointers.delete(e.pointerId);
            if (pointers.size === 0) isPinching = false;
        }
        for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(type, release);
    }
}
