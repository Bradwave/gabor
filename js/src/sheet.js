/**
 * The notes on one or two staves. It writes the same text of the box above, and reads it.
 * @param {*} container Element where it goes, with the staves inside ".staves" and the buttons inside ".sheet-tools".
 * @param {Function} onEdit Called with the new text.
 */
const musicSheetEditor = function (container, onEdit) {

    /**
     * Public methods.
     */
    let publicAPIs = {};

    /*_______________________________________
    |   Notes
    */

    const LETTERS = "abcdefg";

    /**
     * Lengths with their own drawing.
     */
    const LENGTHS = [8, 4, 2, 1, .5, .25];

    /**
     * Voices: arrays of notes { step, accidental, length, volume }. The step counts the white keys from the first "a",
     * and there is none in a pause.
     */
    let voices = [[]];

    /**
     * Voice and index of the selected note.
     */
    let selected = null;

    /**
     * What a new note is like.
     */
    let next = { length: 1, isDotted: false };

    /**
     * Texts before each change.
     */
    let past = [];

    /**
     * Reads the text.
     * @returns Voices, or nothing if something is not clear.
     */
    const read = (text) => {
        const voices = text.toLowerCase().split(";").map(voice => {
            const inside = voice.match(/\[([^\]]*)\]/);
            return inside && inside[1].trim().split(/\s+/).map(word => {
                const found = word.match(/^(_|[a-g][#&]?)(-?\d)?(?:\/(\d*\.?\d+))?(?::(\d*\.?\d+))?$/);
                return found && {
                    step: found[1] === "_" ? undefined : LETTERS.indexOf(found[1][0]) + 7 * (+found[2] || 0),
                    accidental: found[1] === "_" ? "" : found[1].slice(1),
                    length: +(found[3] || 1),
                    volume: +(found[4] || 1)
                };
            });
        });
        return voices.every(voice => voice && voice.every(note => note && note.length > 0)) ? voices : undefined;
    }

    const nameOf = (note) => LETTERS[(note.step % 7 + 7) % 7] + note.accidental + (Math.floor(note.step / 7) || "");

    const write = (music = voices) => music.map(voice => "[" + voice.map(note => {
        const isPause = note.step === undefined;
        const name = isPause ? "_" : nameOf(note);
        return name + "/" + +note.length.toFixed(3) + (note.volume === 1 || isPause ? "" : ":" + +note.volume.toFixed(2));
    }).join(" ") + "]").join("; ");

    /**
     * True if two texts are the same music.
     */
    publicAPIs.isSame = (a, b) => a === b || (!!read(a) && !!read(b) && write(read(a)) === write(read(b)));

    /**
     * Shows a text. It stays as it was if it cannot be read.
     */
    publicAPIs.setText = (text, isTyping = false) => {
        const newVoices = read(text);
        container.classList.toggle("unclear", !newVoices);
        if (!newVoices) return;

        // What was there before the typing can come back with the undo
        const before = write();
        beforeTyping = beforeTyping ?? before;
        voices = newVoices;
        if (write() !== before) selected = null;
        if (!isTyping) {
            if (!isFirst && write() !== beforeTyping) past.push(beforeTyping);
            beforeTyping = undefined;
            isFirst = false;
        }
        chooseBass();
        draw();
    }

    let beforeTyping, isFirst = true;

    const getSelected = () => selected && voices[selected.voice]?.[selected.index];

    /**
     * After a change made here.
     */
    const edited = (before) => {
        past.push(before);
        past = past.slice(-100);
        draw();
        onEdit(write());
    }

    const change = (action) => {
        const before = write();
        action();
        if (write() === before) draw();
        else edited(before);
    }

    /*_______________________________________
    |   Drawing
    */

    const staves = container.querySelector(".staves");

    // What is pressed is always the same rectangle: on a touch screen it must not disappear while it is held
    staves.innerHTML = `<svg tabindex="0" role="application" aria-label="Staff: arrows to choose and move the notes, delete to take them away">
        <g class="drawing"></g><g class="ghost"></g><rect width="100%" height="100%" fill="transparent"/></svg>`;
    const sheet = staves.firstElementChild;

    const GAP = 8;             // between two lines
    const LEFT = 42;           // room for the clef

    /**
     * Step of the lowest line of each staff. The first is a treble staff, with an e; the second a bass staff, with a g.
     */
    let bottomLines = [4, -8];

    /**
     * Lowest and highest step.
     */
    const LEAST = -14, MOST = 7 * 3 + 2;

    /**
     * Octaves written over the bass clef, with a small 8 or 15: a high voice is easier to read, and sounds the same.
     */
    let bassOctaves = 0;

    const chooseBass = () => {
        const steps = (voices[1] || []).map(note => note.step).filter(step => step !== undefined);
        // How far the notes are from the five lines
        const distance = (octaves) => steps.reduce((sum, step) =>
            sum + Math.max(0, -8 + 7 * octaves - step, step - 7 * octaves), 0);
        bassOctaves = [0, 1, 2].reduce((best, octaves) => distance(octaves) < distance(best) ? octaves : best, 0);
        bottomLines = [4, -8 + 7 * bassOctaves];
    }

    /**
     * Pixels for a length of 1, and height of the lowest line of each staff.
     */
    let scale, lows = [], stavesHeight = 0;

    const yOf = (voice, step) => lows[voice] - (step - bottomLines[voice]) * GAP / 2;

    /**
     * A sign of the font Noto Music (see index.html), which has its lines as far from each other as here.
     */
    const sign = (text, x = 0, y = 0, name = "") => `<text class="sign ${name}" x="${x}" y="${y}">${text}</text>`;


    /**
     * The drawing of a length: which note it is, and if there is a dot.
     */
    const shapeOf = (length) => {
        const base = LENGTHS.find(base => base <= length + 1e-6) || .25;
        return { base: base, isDotted: length >= base * 1.5 - 1e-6 };
    }

    /**
     * Draws a note or a pause in 0, 0.
     */
    const drawShape = (length, isPause, isUp) => {
        const { base, isDotted } = shapeOf(length);
        const dot = isDotted ? `<circle class="full" cx="10" cy="${isPause ? -GAP / 2 : -2.5}" r="1.4"/>` : "";

        if (isPause) {
            return dot + ({
                8: `<path class="full" d="M-3 ${-GAP}h5v${GAP}h-5z"/>`,
                4: `<path class="full" d="M-5 ${-GAP}h10v3.5h-10z"/>`,
                2: `<path class="full" d="M-5 -3.5h10v3.5h-10z"/>`,
                1: sign("\u{1D13D}", 0, 2 * GAP),
                .5: sign("\u{1D13E}", 0, 2 * GAP),
                .25: sign("\u{1D13F}", 0, 2 * GAP)
            }[base]);
        }

        const head = `<ellipse class="${base > 1 ? "empty" : "full"}" rx="${base > 2 ? 5.4 : 4.7}" ry="3.3" transform="rotate(-20)"/>`;
        if (base === 8) return dot + head + `<path d="M-7.5-5v10M7.5-5v10"/>`;
        if (base === 4) return dot + head;

        const x = isUp ? 4.3 : -4.3, side = isUp ? -1 : 1, end = side * 26;
        let stem = `<path d="M${x} ${side}V${end}"/>`;
        for (let flag = 0; flag < (base === .5 ? 1 : base === .25 ? 2 : 0); flag++) {
            const y = end - side * flag * 6.5;
            stem += `<path d="M${x} ${y}c.5 ${-side * 6} 7 ${-side * 6} 5.5 ${-side * 14}"/>`;
        }
        return dot + head + stem;
    }

    const ACCIDENTALS = {
        "": "",
        "#": sign("\u266F", -12, 0, "accidental"),
        "&": sign("\u266D", -11.5, 0, "accidental")
    };

    const draw = () => {
        const shown = voices.slice(0, 2);
        const total = Math.max(...shown.map(voice => voice.reduce((sum, note) => sum + note.length, 0)));
        const shortest = Math.min(...shown.flat().map(note => note.length));

        // The same place for the same time in both staves, and room for the shortest note
        const room = staves.clientWidth - LEFT - 34;
        scale = Math.max(27 / Math.max(.25, shortest), Math.min(56, room / Math.max(1, total)));
        const width = Math.max(staves.clientWidth, LEFT + total * scale + 34);

        // Room for the notes far from the lines
        let height = 0;
        lows = shown.map((voice, v) => {
            const bottomLine = bottomLines[v];
            const steps = voice.map(note => note.step).filter(step => step !== undefined);
            const top = Math.max(bottomLine + 11, ...steps.map(step => step + (step < bottomLine + 4 ? 6 : 1)));
            const bottom = Math.min(bottomLine - 4, ...steps.map(step => step - (step < bottomLine + 4 ? 0 : 6)));
            const low = height + (top - bottomLine) * GAP / 2 + 6;
            height = low + (bottomLine - bottom) * GAP / 2 + 8;
            return low;
        });
        // It never gets lower while it is used, or what is below would move
        stavesHeight = Math.max(height, shown.length === lastVoices ? stavesHeight : 0);
        lastVoices = shown.length;

        let drawing = "";
        shown.forEach((voice, v) => {
            for (let line = 0; line < 5; line++) {
                drawing += `<path class="line" d="M0 ${lows[v] - line * GAP}H${width}"/>`;
            }
            drawing += sign(v === 0 ? "\u{1D11E}" : "\u{1D122}", 16, lows[v]);
            if (v === 1 && bassOctaves) {
                drawing += `<text x="16" y="${lows[v] - 4.5 * GAP}">${bassOctaves === 1 ? 8 : 15}</text>`;
            }

            let time = 0;
            voice.forEach((note, i) => {
                const x = LEFT + time * scale + 12;
                const isPause = note.step === undefined;
                const y = isPause ? lows[v] - 2 * GAP : yOf(v, note.step);
                const isSelected = selected && selected.voice === v && selected.index === i;

                // Short lines for the notes out of the staff
                let more = "";
                for (let step = bottomLines[v] - 2; !isPause && step >= note.step; step -= 2) more += `M${x - 8} ${yOf(v, step)}h16`;
                for (let step = bottomLines[v] + 10; !isPause && step <= note.step; step += 2) more += `M${x - 8} ${yOf(v, step)}h16`;
                if (more) drawing += `<path class="line" d="${more}"/>`;

                // The weaker, the lighter
                const opacity = isPause ? 1 : constrain(.35 + .65 * note.volume, .35, 1);
                drawing += `<g class="note${isSelected ? " selected" : ""}" data-time="${time}" data-length="${note.length}" opacity="${opacity}" transform="translate(${x} ${y})">`
                    + drawShape(note.length, isPause, note.step < bottomLines[v] + 4) + (isPause ? "" : ACCIDENTALS[note.accidental]) + "</g>";
                time += note.length;
            });
            drawing += `<path class="line" d="M${LEFT + time * scale + 4} ${lows[v]}v${-4 * GAP}"/>`;
        });

        sheet.setAttribute("width", width);
        sheet.setAttribute("height", stavesHeight);
        sheet.querySelector(".drawing").innerHTML = drawing;
        showGhost();
        drawTools();
    }

    let lastVoices = 0;

    /*_______________________________________
    |   Buttons
    */

    const tools = container.querySelector(".sheet-tools");
    const LENGTH_NAMES = { 4: "whole note", 2: "half note", 1: "quarter note", .5: "eighth note", .25: "sixteenth note" };

    tools.innerHTML = Object.keys(LENGTH_NAMES).sort((a, b) => b - a).map(length =>
        `<button type="button" class="tool" data-length="${length}" title="${LENGTH_NAMES[length]}" aria-label="${LENGTH_NAMES[length]}">
            <svg viewBox="-13 ${length == 4 ? -14 : -29} 26 36">${drawShape(+length, false, true)}</svg></button>`).join("")
        + `<button type="button" class="tool" data-tool="dot" title="Half as long again" aria-label="Dotted"><svg viewBox="-13 -18 26 36"><circle class="full" r="2.6"/></svg></button>
        <i></i>
        <button type="button" class="tool" data-tool="pause" title="Pause" aria-label="Pause"><svg viewBox="-13 -19 26 36">${drawShape(1, true)}</svg></button>
        <button type="button" class="tool" data-tool="#" title="Sharp" aria-label="Sharp"><svg viewBox="-24 -18 26 36">${ACCIDENTALS["#"]}</svg></button>
        <button type="button" class="tool" data-tool="&" title="Flat" aria-label="Flat"><svg viewBox="-24 -21 26 36">${ACCIDENTALS["&"]}</svg></button>
        <i></i>
        <label title="Volume of the note">volume<input class="input-box" data-tool="volume" type="text" inputmode="decimal" maxlength="4" aria-label="Volume of the note"></label>
        <i></i>
        <button type="button" class="tool" data-tool="delete" title="Delete the note" aria-label="Delete the note"><svg class="icon"><use href="#icon-delete"/></svg></button>
        <button type="button" class="tool" data-tool="undo" title="Undo" aria-label="Undo"><svg class="icon"><use href="#icon-undo"/></svg></button>
        <button type="button" class="tool" data-tool="staff"><svg class="icon"><use href="#icon-add"/></svg>staff</button>`;

    const tool = (name) => tools.querySelector(`[data-tool="${name}"]`);

    const drawTools = () => {
        const note = getSelected();
        const { base, isDotted } = note ? shapeOf(note.length) : { base: next.length, isDotted: next.isDotted };
        tools.querySelectorAll("[data-length]").forEach(button => button.setAttribute("aria-pressed", +button.dataset.length === base));
        tool("dot").setAttribute("aria-pressed", isDotted);
        tool("pause").setAttribute("aria-pressed", !!note && note.step === undefined);
        for (const sign of ["#", "&"]) {
            tool(sign).setAttribute("aria-pressed", !!note && note.accidental === sign);
            tool(sign).disabled = !note || note.step === undefined;
        }
        tool("pause").disabled = tool("delete").disabled = !note;
        tool("volume").disabled = !note || note.step === undefined;
        tool("volume").value = note && note.step !== undefined ? note.volume : "";
        tool("undo").disabled = past.length === 0;
        const hasTwo = voices.length > 1;
        tool("staff").title = hasTwo ? "Take the second staff away" : "Add a second staff";
        tool("staff").querySelector("use").setAttribute("href", hasTwo ? "#icon-remove" : "#icon-add");
    }

    const remove = () => change(() => {
        const voice = voices[selected.voice];
        voice.splice(selected.index, 1);
        // A staff always has something
        if (voice.length === 0) voice.push({ step: undefined, accidental: "", length: 1, volume: 1 });
        selected.index = Math.max(0, selected.index - 1);
    });

    const undo = () => {
        if (past.length === 0) return;
        const text = past.pop();
        voices = read(text);
        if (!getSelected()) selected = null;
        chooseBass();
        draw();
        onEdit(text);
    }

    tools.onclick = (e) => {
        const button = e.target.closest("button");
        if (!button) return;
        const note = getSelected();
        const { length, tool } = button.dataset;

        if (length || tool === "dot") {
            const shape = note ? shapeOf(note.length) : { base: next.length, isDotted: next.isDotted };
            next = length ? { length: +length, isDotted: shape.isDotted } : { length: shape.base, isDotted: !shape.isDotted };
            change(() => { if (note) note.length = next.length * (next.isDotted ? 1.5 : 1); });
        } else if (tool === "pause") {
            change(() => { [note.step, note.accidental] = [note.step === undefined ? bottomLines[selected.voice] + 4 : undefined, ""]; });
        } else if (tool === "#" || tool === "&") {
            change(() => { note.accidental = note.accidental === tool ? "" : tool; });
        } else if (tool === "delete") {
            remove();
        } else if (tool === "undo") {
            undo();
        } else if (tool === "staff") {
            change(() => {
                if (voices.length > 1) {
                    voices = voices.slice(0, 1);
                    if (!getSelected()) selected = null;
                } else {
                    voices.push([{ step: undefined, accidental: "", length: 4, volume: 1 }]);
                    chooseBass();
                }
            });
        }
    }

    tool("volume").onchange = () => {
        const volume = parseFloat(tool("volume").value.replace(",", "."));
        change(() => { if (getSelected() && volume >= 0) getSelected().volume = Math.min(99, volume); });
    }

    /*_______________________________________
    |   Notes with the pointer
    */

    /**
     * Finds the note, or the place for a new one, under the pointer.
     */
    const find = (e) => {
        const r = sheet.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        const voice = lows.length > 1 && y > (lows[0] + lows[1] - 4 * GAP) / 2 ? 1 : 0;
        const step = constrain(Math.round((lows[voice] - y) / (GAP / 2)) + bottomLines[voice], LEAST, MOST);

        let time = 0;
        for (let index = 0; index < voices[voice].length; index++) {
            const head = LEFT + time * scale + 12;
            if (Math.abs(x - head) < 10) return { voice, step, index, isNote: true };
            if (x < head) return { voice, step, index, x: x };
            time += voices[voice][index].length;
        }
        return { voice, step, index: voices[voice].length, x: LEFT + time * scale + 12 };
    }

    let held = null;

    // A finger on a note moves it, elsewhere it moves the sheet
    staves.addEventListener("touchstart", (e) => {
        if (e.touches.length === 1 && find(e.touches[0]).isNote) e.preventDefault();
    }, { passive: false });

    staves.onpointerdown = (e) => {
        if (e.button) return;
        const found = find(e);
        held = { ...found, startX: e.clientX, startY: e.clientY, before: write(), hasMoved: false };
        if (!found.isNote) return;

        selected = { voice: found.voice, index: found.index };
        held.noteStep = getSelected().step;
        held.grabbed = found.step;
        draw();
        staves.setPointerCapture(e.pointerId);
    }

    staves.onpointermove = (e) => {
        if (!held) {
            // The arrow is hidden: the new note, or the one under it, tells where it is
            if (e.pointerType === "mouse") showGhost(find(e));
            return;
        }
        if (Math.hypot(e.clientX - held.startX, e.clientY - held.startY) > 4) held.hasMoved = true;

        // Up and down: another note
        if (held.isNote && held.hasMoved && held.noteStep !== undefined) {
            const r = sheet.getBoundingClientRect();
            const step = Math.round((lows[held.voice] - (e.clientY - r.top)) / (GAP / 2)) + bottomLines[held.voice];
            const note = getSelected();
            const moved = constrain(held.noteStep + step - held.grabbed, LEAST, MOST);
            if (note && note.step !== moved) {
                note.step = moved;
                draw();
            }
        }
    }

    staves.onpointerup = () => {
        if (!held) return;
        const { voice, step, index, isNote, hasMoved, before, noteStep, grabbed } = held;
        held = null;

        if (!isNote && !hasMoved) {
            // A new note where there was nothing
            change(() => {
                voices[voice].splice(index, 0, { step: step, accidental: "", length: next.length * (next.isDotted ? 1.5 : 1), volume: 1 });
                selected = { voice, index };
            });
        } else if (isNote && !hasMoved && noteStep === undefined) {
            // A pause becomes a note, where it was pressed twice
            if (lastPause === voice + "," + index) change(() => { getSelected().step = grabbed; });
        } else if (isNote && write() !== before) {
            edited(before);
        }
        lastPause = isNote && noteStep === undefined ? voice + "," + index : null;
        sheet.focus({ preventScroll: true });
    }

    let lastPause = null;

    // The finger was moving the page
    staves.onpointercancel = () => held = null;
    staves.onpointerleave = () => showGhost();

    /**
     * Shows where a new note would go.
     */
    const showGhost = (place) => {
        const ghost = staves.querySelector(".ghost");
        const notes = [...staves.querySelectorAll(".note")];
        const under = place?.isNote ? place.index + (place.voice ? voices[0].length : 0) : -1;
        notes.forEach((note, i) => note.classList.toggle("under", i === under));
        ghost.innerHTML = !place || place.isNote ? "" :
            `<g transform="translate(${place.x} ${yOf(place.voice, place.step)})">${drawShape(next.length * (next.isDotted ? 1.5 : 1), false, place.step < bottomLines[place.voice] + 4)}</g>`;
    }

    container.onkeydown = (e) => {
        if (e.target.matches("input")) return;
        if ((e.ctrlKey || e.metaKey) && e.key === "z") {
            e.preventDefault();
            undo();
            return;
        }
        if (!staves.contains(e.target)) return;

        const note = getSelected();
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            const voice = selected?.voice || 0;
            const index = selected ? selected.index + (e.key === "ArrowRight" ? 1 : -1) : 0;
            selected = { voice, index: constrain(index, 0, voices[voice].length - 1) };
            draw();
        } else if (note && note.step !== undefined && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            change(() => { note.step = constrain(note.step + (e.key === "ArrowUp" ? 1 : -1), LEAST, MOST); });
        } else if (note && (e.key === "Delete" || e.key === "Backspace")) {
            remove();
        } else if (e.key === "Escape") {
            selected = null;
            draw();
        } else {
            return;
        }
        e.preventDefault();
        sheet.focus({ preventScroll: true });
        staves.querySelector(".selected")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    /**
     * Colors the notes that are playing.
     * @param {Number} position Position in the signal, from 0 to 1. Nothing if it is not playing.
     */
    publicAPIs.follow = (position) => {
        const total = Math.max(...voices.map(voice => voice.reduce((sum, note) => sum + note.length, 0)));
        const now = position * total;
        staves.querySelectorAll(".note").forEach(note => {
            const start = +note.dataset.time;
            note.classList.toggle("playing", position !== undefined && now >= start && now < start + +note.dataset.length);
        });

        // A long sheet follows the music
        const x = LEFT + now * scale;
        if (position !== undefined && (x < staves.scrollLeft || x > staves.scrollLeft + staves.clientWidth - 40)) {
            staves.scrollLeft = x - LEFT;
        }
    }

    window.addEventListener("resize", () => draw());

    // Returns public methods
    return publicAPIs;
}
