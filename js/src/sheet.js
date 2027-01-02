/**
 * Interactive music sheet editor on one or two staves (treble and bass).
 * Reads and writes the same text notation used by the music-sheet textarea.
 * @param {HTMLElement} container Element containing ".staves" and ".sheet-tools".
 * @param {Function} onEdit Callback invoked with the updated notation string.
 * @returns Public APIs.
 */
let musicSheetEditor = function (container, onEdit) {

    /**
     * Public methods.
     */
    let publicAPIs = {};

    /*_______________________________________
    |   Notes and notation
    */

    const LETTERS = "abcdefg";

    /**
     * Note lengths with dedicated glyphs.
     */
    const LENGTHS = [8, 4, 2, 1, 0.5, 0.25];

    /**
     * Voices: arrays of notes { step, accidental, length, volume }.
     * Diatonic step counts white keys from the fundamental "a"; undefined marks a rest.
     */
    let voices = [[]];

    /**
     * Voice and note index currently selected, or null.
     */
    let selected = null;

    /**
     * Duration settings applied to newly inserted notes.
     */
    let nextNote = { length: 1, isDotted: false };

    /**
     * Undo history storing notation strings before each edit.
     */
    let history = [];

    /**
     * Snapshot captured when free-form typing starts in the textarea.
     */
    let beforeTyping;
    let isFirst = true;

    /**
     * Parses notation text into diatonic voice arrays for staff rendering.
     * Kept separate from musicManager.fromStringToMusic() because staff notation must
     * preserve unscaled durations/volumes, rest markers, and enharmonic spellings (a# vs b&).
     * @param {String} text Notation string such as "[a#/1 a1/2:2]; [f1/2 _/1]".
     * @returns {Array|undefined} Parsed voices, or undefined if the syntax is invalid.
     */
    const parseVoices = (text) => {
        const parsed = text.toLowerCase().split(";").map(voiceText => {
            const match = voiceText.match(/\[([^\]]*)\]/);
            return match && match[1].trim().split(/\s+/).map(token => {
                const found = token.match(/^(_|[a-g][#&]?)(-?\d)?(?:\/(\d*\.?\d+))?(?::(\d*\.?\d+))?$/);
                return found && {
                    step: found[1] === "_" ? undefined : LETTERS.indexOf(found[1][0]) + 7 * (+found[2] || 0),
                    accidental: found[1] === "_" ? "" : found[1].slice(1),
                    length: +(found[3] || 1),
                    volume: +(found[4] || 1)
                };
            });
        });
        return parsed.every(voice => voice && voice.every(note => note && note.length > 0)) ? parsed : undefined;
    }

    /**
     * Formats a single note's pitch name (e.g. "a#", "c1", "g-1").
     * @param {Object} note Note object.
     * @returns {String} Pitch string.
     */
    const nameOf = (note) => {
        return LETTERS[(note.step % 7 + 7) % 7] + note.accidental + (Math.floor(note.step / 7) || "");
    }

    /**
     * Serializes voice arrays back into the text notation format.
     * @param {Array} music Voices array (defaults to current voices).
     * @returns {String} Serialized notation string.
     */
    const serializeVoices = (music = voices) => {
        return music.map(voice => "[" + voice.map(note => {
            const isPause = note.step === undefined;
            const name = isPause ? "_" : nameOf(note);
            return name + "/" + +note.length.toFixed(3) + (note.volume === 1 || isPause ? "" : ":" + +note.volume.toFixed(2));
        }).join(" ") + "]").join("; ");
    }

    /**
     * Returns whether two notation strings represent the same music.
     * @param {String} a First notation string.
     * @param {String} b Second notation string.
     * @returns {Boolean} True if equivalent.
     */
    publicAPIs.isSame = (a, b) => {
        if (a === b) return true;
        const parsedA = parseVoices(a);
        const parsedB = parseVoices(b);
        return Boolean(parsedA && parsedB && serializeVoices(parsedA) === serializeVoices(parsedB));
    }

    /**
     * Loads notation text into the editor. Leaves the staves unchanged if invalid.
     * @param {String} text Notation string.
     * @param {Boolean} isTyping True while the user is actively typing in the textarea.
     */
    publicAPIs.setText = (text, isTyping = false) => {
        const newVoices = parseVoices(text);
        container.classList.toggle("unclear", !newVoices);
        if (!newVoices) return;

        // Preserve the state before typing so Undo restores it cleanly
        const before = serializeVoices();
        beforeTyping = beforeTyping ?? before;
        voices = newVoices;
        if (serializeVoices() !== before) selected = null;
        if (!isTyping) {
            if (!isFirst && serializeVoices() !== beforeTyping) history.push(beforeTyping);
            beforeTyping = undefined;
            isFirst = false;
        }
        chooseBassOctave();
        draw();
    }

    /**
     * Returns the currently selected note object, or null/undefined.
     */
    const getSelectedNote = () => {
        return selected && voices[selected.voice] && voices[selected.voice][selected.index];
    }

    /**
     * Commits an edit made on the staves, recording undo history and notifying listeners.
     * @param {String} before Serialized notation prior to the edit.
     */
    const commitEdit = (before) => {
        history.push(before);
        history = history.slice(-100);
        draw();
        onEdit(serializeVoices());
    }

    /**
     * Applies a mutation to the voices and commits if the serialized notation changed.
     * @param {Function} action Mutation callback.
     */
    const applyChange = (action) => {
        const before = serializeVoices();
        action();
        if (serializeVoices() === before) draw();
        else commitEdit(before);
    }

    /*_______________________________________
    |   SVG drawing and layout
    */

    const staves = container.querySelector(".staves");

    // Keep a persistent transparent hit rect so touch gestures never lose their target
    staves.innerHTML = `<svg tabindex="0" role="application" aria-label="Staff: arrows to choose and move the notes, delete to take them away">
        <g class="drawing"></g><g class="ghost"></g><rect width="100%" height="100%" fill="transparent"/></svg>`;
    const svgSheet = staves.firstElementChild;
    const drawingLayer = svgSheet.querySelector(".drawing");
    const ghostLayer = svgSheet.querySelector(".ghost");

    const LINE_GAP = 8;
    const CLEF_MARGIN = 42;

    /**
     * Diatonic step of the lowest line of each staff (treble E4 = 4, bass G2 = -8).
     */
    let bottomLines = [4, -8];

    /**
     * Lowest and highest editable diatonic steps.
     */
    const MIN_STEP = -14;
    const MAX_STEP = 7 * 3 + 2;

    /**
     * Octave transposition indicator (0, 1 -> "8", 2 -> "15") above the bass clef.
     */
    let bassOctaves = 0;

    /**
     * Chooses the bass clef octave shift that minimizes ledger lines for voice 2.
     */
    const chooseBassOctave = () => {
        const steps = (voices[1] || []).map(note => note.step).filter(step => step !== undefined);
        const ledgerDistance = (octaves) => steps.reduce((sum, step) => {
            return sum + Math.max(0, -8 + 7 * octaves - step, step - 7 * octaves);
        }, 0);
        bassOctaves = [0, 1, 2].reduce((best, octaves) => {
            return ledgerDistance(octaves) < ledgerDistance(best) ? octaves : best;
        }, 0);
        bottomLines = [4, -8 + 7 * bassOctaves];
    }

    /**
     * Horizontal pixels per beat, bottom-line Y coordinate per staff, and sticky SVG height.
     */
    let scale = 1;
    let staffBottomYs = [];
    let stavesHeight = 0;
    let lastVoiceCount = 0;

    /**
     * Cached rendered note elements with their start/end times for zero-query 60fps follow().
     */
    let cachedNotes = [];
    let cachedTotalDuration = 0;

    /**
     * Cached hover state to avoid redundant DOM updates in showGhost().
     */
    let lastUnderIndex = -1;
    let lastGhostKey = "";

    const yOf = (voice, step) => {
        return staffBottomYs[voice] - (step - bottomLines[voice]) * LINE_GAP / 2;
    }

    /**
     * Builds an SVG text element using the Noto Music font.
     */
    const musicSign = (text, x = 0, y = 0, className = "") => {
        return `<text class="sign ${className}" x="${x}" y="${y}">${text}</text>`;
    }

    /**
     * Maps a note duration to its base glyph length and dotted flag.
     * @param {Number} length Duration value.
     * @returns {{ base: Number, isDotted: Boolean }} Glyph descriptor.
     */
    const shapeOf = (length) => {
        const base = LENGTHS.find(candidate => candidate <= length + 1e-6) || 0.25;
        return { base: base, isDotted: length >= base * 1.5 - 1e-6 };
    }

    /**
     * Renders SVG markup for a note or rest centered at (0, 0).
     * @param {Number} length Duration value.
     * @param {Boolean} isPause True for a rest.
     * @param {Boolean} stemUp True if the stem points upward.
     * @returns {String} SVG fragment.
     */
    const drawShape = (length, isPause, stemUp) => {
        const { base, isDotted } = shapeOf(length);
        const dot = isDotted ? `<circle class="full" cx="10" cy="${isPause ? -LINE_GAP / 2 : -2.5}" r="1.4"/>` : "";

        if (isPause) {
            return dot + ({
                8: `<path class="full" d="M-3 ${-LINE_GAP}h5v${LINE_GAP}h-5z"/>`,
                4: `<path class="full" d="M-5 ${-LINE_GAP}h10v3.5h-10z"/>`,
                2: `<path class="full" d="M-5 -3.5h10v3.5h-10z"/>`,
                1: musicSign("\u{1D13D}", 0, 2 * LINE_GAP),
                0.5: musicSign("\u{1D13E}", 0, 2 * LINE_GAP),
                0.25: musicSign("\u{1D13F}", 0, 2 * LINE_GAP)
            }[base]);
        }

        const head = `<ellipse class="${base > 1 ? "empty" : "full"}" rx="${base > 2 ? 5.4 : 4.7}" ry="3.3" transform="rotate(-20)"/>`;
        if (base === 8) return dot + head + `<path d="M-7.5-5v10M7.5-5v10"/>`;
        if (base === 4) return dot + head;

        const x = stemUp ? 4.3 : -4.3;
        const side = stemUp ? -1 : 1;
        const end = side * 26;
        let stem = `<path d="M${x} ${side}V${end}"/>`;
        const flags = base === 0.5 ? 1 : (base === 0.25 ? 2 : 0);
        for (let flag = 0; flag < flags; flag++) {
            const y = end - side * flag * 6.5;
            stem += `<path d="M${x} ${y}c.5 ${-side * 6} 7 ${-side * 6} 5.5 ${-side * 14}"/>`;
        }
        return dot + head + stem;
    }

    const ACCIDENTALS = {
        "": "",
        "#": musicSign("\u266F", -12, 0, "accidental"),
        "&": musicSign("\u266D", -11.5, 0, "accidental")
    };

    /**
     * Re-renders the SVG staves, caches note DOM references for playback, and refreshes tools.
     */
    const draw = () => {
        const shown = voices.slice(0, 2);
        const total = Math.max(0, ...shown.map(voice => voice.reduce((sum, note) => sum + note.length, 0)));
        const shortest = Math.min(Infinity, ...shown.flat().map(note => note.length));

        // Align identical times across both staves while leaving space for the shortest note
        const availableWidth = staves.clientWidth - CLEF_MARGIN - 34;
        scale = Math.max(27 / Math.max(0.25, shortest), Math.min(56, availableWidth / Math.max(1, total)));
        const width = Math.max(staves.clientWidth, CLEF_MARGIN + total * scale + 34);

        // Allocate vertical room for ledger lines and stems
        let height = 0;
        staffBottomYs = shown.map((voice, v) => {
            const bottomLine = bottomLines[v];
            const steps = voice.map(note => note.step).filter(step => step !== undefined);
            const top = Math.max(bottomLine + 11, ...steps.map(step => step + (step < bottomLine + 4 ? 6 : 1)));
            const bottom = Math.min(bottomLine - 4, ...steps.map(step => step - (step < bottomLine + 4 ? 0 : 6)));
            const low = height + (top - bottomLine) * LINE_GAP / 2 + 6;
            height = low + (bottomLine - bottom) * LINE_GAP / 2 + 8;
            return low;
        });

        // Keep height monotonic while the staff count is unchanged to avoid layout jumps
        stavesHeight = Math.max(height, shown.length === lastVoiceCount ? stavesHeight : 0);
        lastVoiceCount = shown.length;

        let drawing = "";
        shown.forEach((voice, v) => {
            for (let line = 0; line < 5; line++) {
                drawing += `<path class="line" d="M0 ${staffBottomYs[v] - line * LINE_GAP}H${width}"/>`;
            }
            drawing += musicSign(v === 0 ? "\u{1D11E}" : "\u{1D122}", 16, staffBottomYs[v]);
            if (v === 1 && bassOctaves) {
                drawing += `<text x="16" y="${staffBottomYs[v] - 4.5 * LINE_GAP}">${bassOctaves === 1 ? 8 : 15}</text>`;
            }

            let time = 0;
            voice.forEach((note, i) => {
                const x = CLEF_MARGIN + time * scale + 12;
                const isPause = note.step === undefined;
                const y = isPause ? staffBottomYs[v] - 2 * LINE_GAP : yOf(v, note.step);
                const isSelected = selected && selected.voice === v && selected.index === i;

                // Ledger lines for notes above or below the five staff lines
                let ledgers = "";
                for (let step = bottomLines[v] - 2; !isPause && step >= note.step; step -= 2) {
                    ledgers += `M${x - 8} ${yOf(v, step)}h16`;
                }
                for (let step = bottomLines[v] + 10; !isPause && step <= note.step; step += 2) {
                    ledgers += `M${x - 8} ${yOf(v, step)}h16`;
                }
                if (ledgers) drawing += `<path class="line" d="${ledgers}"/>`;

                // Quieter notes are drawn lighter
                const opacity = isPause ? 1 : constrain(0.35 + 0.65 * note.volume, 0.35, 1);
                drawing += `<g class="note${isSelected ? " selected" : ""}" data-time="${time}" data-length="${note.length}" opacity="${opacity}" transform="translate(${x} ${y})">`
                    + drawShape(note.length, isPause, note.step < bottomLines[v] + 4)
                    + (isPause ? "" : ACCIDENTALS[note.accidental])
                    + "</g>";
                time += note.length;
            });
            drawing += `<path class="line" d="M${CLEF_MARGIN + time * scale + 4} ${staffBottomYs[v]}v${-4 * LINE_GAP}"/>`;
        });

        svgSheet.setAttribute("width", width);
        svgSheet.setAttribute("height", stavesHeight);
        drawingLayer.innerHTML = drawing;

        // Cache note elements and total duration across all voices for 60fps follow()
        cachedTotalDuration = Math.max(0, ...voices.map(voice => voice.reduce((sum, note) => sum + note.length, 0)));
        const noteElements = drawingLayer.querySelectorAll(".note");
        cachedNotes = new Array(noteElements.length);
        for (let i = 0; i < noteElements.length; i++) {
            const element = noteElements[i];
            const start = +element.dataset.time;
            cachedNotes[i] = {
                element: element,
                start: start,
                end: start + +element.dataset.length
            };
        }

        lastUnderIndex = -1;
        lastGhostKey = "";
        showGhost();
        drawTools();
    }

    /*_______________________________________
    |   Toolbar
    */

    const tools = container.querySelector(".sheet-tools");
    const LENGTH_NAMES = {
        4: "whole note",
        2: "half note",
        1: "quarter note",
        0.5: "eighth note",
        0.25: "sixteenth note"
    };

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

    const getTool = (name) => tools.querySelector(`[data-tool="${name}"]`);

    /**
     * Synchronizes toolbar button states with the current selection.
     */
    const drawTools = () => {
        const note = getSelectedNote();
        const { base, isDotted } = note ? shapeOf(note.length) : { base: nextNote.length, isDotted: nextNote.isDotted };
        tools.querySelectorAll("[data-length]").forEach(button => {
            button.setAttribute("aria-pressed", +button.dataset.length === base);
        });
        getTool("dot").setAttribute("aria-pressed", isDotted);
        getTool("pause").setAttribute("aria-pressed", Boolean(note && note.step === undefined));
        for (const sign of ["#", "&"]) {
            getTool(sign).setAttribute("aria-pressed", Boolean(note && note.accidental === sign));
            getTool(sign).disabled = !note || note.step === undefined;
        }
        getTool("pause").disabled = getTool("delete").disabled = !note;
        getTool("volume").disabled = !note || note.step === undefined;
        getTool("volume").value = note && note.step !== undefined ? note.volume : "";
        getTool("undo").disabled = history.length === 0;
        const hasTwo = voices.length > 1;
        getTool("staff").title = hasTwo ? "Take the second staff away" : "Add a second staff";
        getTool("staff").querySelector("use").setAttribute("href", hasTwo ? "#icon-remove" : "#icon-add");
    }

    /**
     * Removes the currently selected note, keeping at least a rest in its staff.
     */
    const removeSelectedNote = () => applyChange(() => {
        const voice = voices[selected.voice];
        voice.splice(selected.index, 1);
        if (voice.length === 0) {
            voice.push({ step: undefined, accidental: "", length: 1, volume: 1 });
        }
        selected.index = Math.max(0, selected.index - 1);
    });

    /**
     * Restores the previous state from undo history.
     */
    const undo = () => {
        if (history.length === 0) return;
        const previousText = history.pop();
        voices = parseVoices(previousText);
        if (!getSelectedNote()) selected = null;
        chooseBassOctave();
        draw();
        onEdit(previousText);
    }

    tools.onclick = (event) => {
        const button = event.target.closest("button");
        if (!button) return;
        const note = getSelectedNote();
        const { length, tool } = button.dataset;

        if (length || tool === "dot") {
            const shape = note ? shapeOf(note.length) : { base: nextNote.length, isDotted: nextNote.isDotted };
            nextNote = length
                ? { length: +length, isDotted: shape.isDotted }
                : { length: shape.base, isDotted: !shape.isDotted };
            applyChange(() => {
                if (note) note.length = nextNote.length * (nextNote.isDotted ? 1.5 : 1);
            });
        } else if (tool === "pause") {
            applyChange(() => {
                [note.step, note.accidental] = [note.step === undefined ? bottomLines[selected.voice] + 4 : undefined, ""];
            });
        } else if (tool === "#" || tool === "&") {
            applyChange(() => {
                note.accidental = note.accidental === tool ? "" : tool;
            });
        } else if (tool === "delete") {
            removeSelectedNote();
        } else if (tool === "undo") {
            undo();
        } else if (tool === "staff") {
            applyChange(() => {
                if (voices.length > 1) {
                    // Remove only voice 2 so any additional voices (3+) are preserved
                    voices.splice(1, 1);
                    if (selected && selected.voice === 1) selected = null;
                    else if (!getSelectedNote()) selected = null;
                    chooseBassOctave();
                } else {
                    voices.push([{ step: undefined, accidental: "", length: 4, volume: 1 }]);
                    chooseBassOctave();
                }
            });
        }
    };

    getTool("volume").onchange = () => {
        const volume = parseFloat(getTool("volume").value.replace(",", "."));
        applyChange(() => {
            if (getSelectedNote() && volume >= 0) {
                getSelectedNote().volume = Math.min(99, volume);
            }
        });
    };

    /*_______________________________________
    |   Pointer and keyboard editing
    */

    /**
     * Resolves a pointer event to either an existing note or an insertion slot.
     * @param {PointerEvent|Touch} event Pointer or touch event.
     * @returns {Object} Hit descriptor { voice, step, index, isNote?, x? }.
     */
    const findSlot = (event) => {
        const rect = svgSheet.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const voice = staffBottomYs.length > 1 && y > (staffBottomYs[0] + staffBottomYs[1] - 4 * LINE_GAP) / 2 ? 1 : 0;
        const step = constrain(Math.round((staffBottomYs[voice] - y) / (LINE_GAP / 2)) + bottomLines[voice], MIN_STEP, MAX_STEP);

        let time = 0;
        for (let index = 0; index < voices[voice].length; index++) {
            const headX = CLEF_MARGIN + time * scale + 12;
            if (Math.abs(x - headX) < 10) return { voice, step, index, isNote: true };
            if (x < headX) return { voice, step, index, x: x };
            time += voices[voice][index].length;
        }
        return { voice, step, index: voices[voice].length, x: CLEF_MARGIN + time * scale + 12 };
    }

    let held = null;
    let lastPauseKey = null;

    // A finger on a note drags its pitch; elsewhere it scrolls the staves
    staves.addEventListener("touchstart", (event) => {
        if (event.touches.length === 1 && findSlot(event.touches[0]).isNote) {
            event.preventDefault();
        }
    }, { passive: false });

    staves.onpointerdown = (event) => {
        if (event.button) return;
        const found = findSlot(event);
        held = {
            ...found,
            startX: event.clientX,
            startY: event.clientY,
            before: serializeVoices(),
            hasMoved: false
        };
        if (!found.isNote) return;

        selected = { voice: found.voice, index: found.index };
        held.noteStep = getSelectedNote().step;
        held.grabbed = found.step;
        draw();
        staves.setPointerCapture(event.pointerId);
    };

    staves.onpointermove = (event) => {
        if (!held) {
            if (event.pointerType === "mouse") showGhost(findSlot(event));
            return;
        }
        if (Math.hypot(event.clientX - held.startX, event.clientY - held.startY) > 4) {
            held.hasMoved = true;
        }

        // Dragging vertically changes the selected note's pitch
        if (held.isNote && held.hasMoved && held.noteStep !== undefined) {
            const rect = svgSheet.getBoundingClientRect();
            const step = Math.round((staffBottomYs[held.voice] - (event.clientY - rect.top)) / (LINE_GAP / 2)) + bottomLines[held.voice];
            const note = getSelectedNote();
            const movedStep = constrain(held.noteStep + step - held.grabbed, MIN_STEP, MAX_STEP);
            if (note && note.step !== movedStep) {
                note.step = movedStep;
                draw();
            }
        }
    };

    staves.onpointerup = () => {
        if (!held) return;
        const { voice, step, index, isNote, hasMoved, before, noteStep, grabbed } = held;
        held = null;

        if (!isNote && !hasMoved) {
            // Insert a new note at the clicked position
            applyChange(() => {
                voices[voice].splice(index, 0, {
                    step: step,
                    accidental: "",
                    length: nextNote.length * (nextNote.isDotted ? 1.5 : 1),
                    volume: 1
                });
                selected = { voice, index };
            });
        } else if (isNote && !hasMoved && noteStep === undefined) {
            // Clicking a rest twice converts it into a note at the clicked pitch
            if (lastPauseKey === voice + "," + index) {
                applyChange(() => { getSelectedNote().step = grabbed; });
            }
        } else if (isNote && serializeVoices() !== before) {
            commitEdit(before);
        }
        lastPauseKey = isNote && noteStep === undefined ? voice + "," + index : null;
        svgSheet.focus({ preventScroll: true });
    };

    staves.onpointercancel = () => {
        held = null;
    };

    staves.onpointerleave = () => {
        showGhost();
    };

    /**
     * Highlights the hovered note or draws a ghost preview at the insertion slot,
     * skipping DOM updates when the hovered slot has not changed.
     * @param {Object} [place] Slot descriptor from findSlot(), or undefined to clear.
     */
    const showGhost = (place) => {
        const under = place && place.isNote ? place.index + (place.voice ? voices[0].length : 0) : -1;
        if (under !== lastUnderIndex) {
            if (lastUnderIndex >= 0 && cachedNotes[lastUnderIndex]) {
                cachedNotes[lastUnderIndex].element.classList.remove("under");
            }
            if (under >= 0 && cachedNotes[under]) {
                cachedNotes[under].element.classList.add("under");
            }
            lastUnderIndex = under;
        }

        const noteLength = nextNote.length * (nextNote.isDotted ? 1.5 : 1);
        const ghostKey = !place || place.isNote
            ? ""
            : place.voice + ":" + place.step + ":" + Math.round(place.x) + ":" + noteLength;
        if (ghostKey !== lastGhostKey) {
            lastGhostKey = ghostKey;
            ghostLayer.innerHTML = ghostKey
                ? `<g transform="translate(${place.x} ${yOf(place.voice, place.step)})">${drawShape(noteLength, false, place.step < bottomLines[place.voice] + 4)}</g>`
                : "";
        }
    }

    container.onkeydown = (event) => {
        if (event.target.matches("input")) return;
        if ((event.ctrlKey || event.metaKey) && event.key === "z") {
            event.preventDefault();
            undo();
            return;
        }
        if (!staves.contains(event.target)) return;

        const note = getSelectedNote();
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            const voice = selected ? selected.voice : 0;
            const index = selected ? selected.index + (event.key === "ArrowRight" ? 1 : -1) : 0;
            selected = { voice, index: constrain(index, 0, voices[voice].length - 1) };
            draw();
        } else if (note && note.step !== undefined && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
            applyChange(() => {
                note.step = constrain(note.step + (event.key === "ArrowUp" ? 1 : -1), MIN_STEP, MAX_STEP);
            });
        } else if (note && (event.key === "Delete" || event.key === "Backspace")) {
            removeSelectedNote();
        } else if (event.key === "Escape") {
            selected = null;
            draw();
        } else {
            return;
        }
        event.preventDefault();
        svgSheet.focus({ preventScroll: true });
        const selectedEl = drawingLayer.querySelector(".selected");
        if (selectedEl) selectedEl.scrollIntoView({ block: "nearest", inline: "nearest" });
    };

    /**
     * Highlights notes active at the given normalized playback position and scrolls if needed.
     * @param {Number|undefined} position Normalized position in [0, 1], or undefined when stopped.
     */
    publicAPIs.follow = (position) => {
        const isPlaying = position !== undefined;
        const now = isPlaying ? position * cachedTotalDuration : -1;
        for (let i = 0; i < cachedNotes.length; i++) {
            const item = cachedNotes[i];
            item.element.classList.toggle("playing", isPlaying && now >= item.start && now < item.end);
        }

        // Scroll long sheets to keep the active note in view
        const x = CLEF_MARGIN + now * scale;
        if (isPlaying && (x < staves.scrollLeft || x > staves.scrollLeft + staves.clientWidth - 40)) {
            staves.scrollLeft = x - CLEF_MARGIN;
        }
    }

    /**
     * Redraws the staves after container resize.
     */
    publicAPIs.resize = () => {
        draw();
    }

    // Returns public methods
    return publicAPIs;
};
