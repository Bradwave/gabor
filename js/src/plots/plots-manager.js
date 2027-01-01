/**
 * Manages plots, sort of...
 * @returns Public APIs.
 */
const plotsManager = new function () {

    /**
     * Public methods.
     */
    let publicAPIs = {};

    /**
     * Number of milliseconds to wait after resizing.
     * @type {Number}
     */
    const waitTime = 200;

    let resizeTimeout;

    /**
     * Refresh button.
     */
    const refreshButton = document.getElementById("refresh-all");

    /**
     * Button for the second window, and its controls.
     */
    const secondWindowButton = document.getElementById("second-window");
    const secondWindowControls = document.getElementById("second-window-controls");

    /**
     * Spinning loaders.
     */
    const loaders = [...document.getElementsByName("plot-loader")];

    /**
     * Plot containers.
     */
    const canvases = [...document.getElementsByName("plot")];

    /**
     * Window buttons.
     */
    const windowMoveButtons = [document.getElementById("window-1"), document.getElementById("window-2")];

    /**
     * Reset windows positions button.
     */
    const resetWindowsButton = document.getElementById("reset-window");

    /**
     * Fourier transform button.
     */
    const fourierMoveButton = document.getElementById("fourier-movable");

    /**
     * Reset Fourier transform position button.
     */
    const resetFourierButton = document.getElementById("reset-fourier");

    /**
     * Show or hide processed spectrogram.
     */
    const processedButton = document.getElementById("processed");

    /**
     * Edit the spectrogram.
     */
    const editButton = document.getElementById("edit");

    /**
    * Cut the selected area in the spectrogram.
    */
    const cutButton = document.getElementById("cut");

    /**
     * Cut the selected area in the spectrogram.
     */
    const amplitudesButton = document.getElementById("amplitude-view");

    /**
     * Cut the selected area in the spectrogram.
     */
    const signalVisibilityButton = document.getElementById("signal-visibility");

    /**
    * Cut the selected area in the spectrogram.
    */
    const window1VisibilityButton = document.getElementById("window-1-visibility");

    /**
     * Cut the selected area in the spectrogram.
     */
    const window2VisibilityButton = document.getElementById("window-2-visibility");

    /**
     * Cut the selected area in the spectrogram.
     */
    const fourierVisibilityButton = document.getElementById("fourier-visibility");

    /**
    * Selection element div.
    */
    const selectionArea = document.getElementById("selection-area");

    /**
     * Plots.
     */
    let plots = new Map();

    /**
     * True if the window is movable, false otherwise.
     */
    let movableWindows = [true, true];

    /**
     * Sigma of the first window.
     */
    let sigma1 = 0.5;

    /**
     * Sigma of the second window.
     */
    let sigma2 = 1;

    /**
     * True if two windows are used, false otherwise.
     */
    let useTwoWindows = false;

    /**
     * Time scale factor for the plots.
     */
    let timeScale = 20;

    /**
     * Base frequency.
     */
    let baseFreq = 1;

    /**
     * Music volume multiplier.
     */
    let volume = 1;

    let expPower = 6;

    /**
     * Noise factor
     */
    let noiseFactor = 0.1;

    /**
     * Number of sampled points for the signal and window.
     */
    let signalNumPoints = 1200;

    /**
     * Time sampling rate.
     */
    let timeRate = 5;

    /**
     * Frequency sampling rate.
     */
    let freqRate = 15;

    /**
     * Padding for the Gabor transform plot.
     */
    let padding = .05;

    /**
     * True if the Fourier plot is visible, false otherwise.
     */
    let fourierVisible = { previous: false, current: false };

    /**
     * True if the Fourier transform is movable, false otherwise.
     */
    let fourierMovable = false;

    /**
     * Exponent used to scale the Fourier spectrogram.
     */
    let fourierPower = 4;

    /**
     * Percentage of the canvas width used for the Fourier plot.
     */
    let fourierScale = 0.1;

    /**
     * Fourier frequency sample rate.
     */
    let fourierFreqRate = 15;

    /**
     * Position fo the Fourier transform.
     */
    let fourierPosition = 0;

    /**
     * Denoise factor.
     */
    let denoiseFactor = 0.1;

    /**
    * True if the processed spectrogram is visible, false otherwise.
    */
    let showProcessed = false;

    /**
     * True if the spectrogram can be edited, false otherwise.
     */
    let isEditable = { previous: false, current: false };

    /**
     * True if amplitudes are shown, false otherwise.
     */
    let showAmplitudes = false;

    /**
     * True if the signal is shown, false otherwise.
     */
    let showSignal = true;

    /**
     * Ture if the first window is shown, false otherwise.
     */
    let showWindow1 = true;

    /**
     * Ture if the second window is shown, false otherwise.
     */
    let showWindow2 = true;

    /**
     * Music sheet for the signal.
     */
    let musicSheet = "[a#/1 a1/2:2 a2/1.5:0.5]; [f1/2:1.5 _/1.5 g&1/0.5]";

    /**
     * Signal f(x)
     */
    let signal;

    /**
     * Gabor and Fourier transform controller.
     */
    let analysisController;

    // Creates the plots.
    publicAPIs.createPlots = function () {
        // Window plot
        plots.set(
            'window',
            new windowPlot("window")
        );

        // Window plot
        plots.set(
            'synthesis',
            new synthesisPlot("synthesis")
        );
    }

    /**
     * Updates the plots.
     */
    publicAPIs.update = function () {
        updateInputBoxes();

        musicManager.setTimeScale(timeScale);
        musicManager.setVolume(volume);

        //Signal setup
        try {
            signal = new musicSignal(
                musicManager.fromStringToMusic(musicSheet),
                {
                    N: signalNumPoints,
                    baseFreq: baseFreq,
                    expPower: expPower,
                    noiseFactor: noiseFactor
                });
        } catch (error) {
            console.log(error);
            signal = new musicSignal(
                musicManager.fromStringToMusic("[a/1:1]"),
                {
                    N: signalNumPoints,
                    noiseFactor: noiseFactor
                });
        }

        // Windows setup
        const g1 = new gaussianWindow(sigma1,
            {
                N: signalNumPoints,
                L: signal.getDuration()
            }
        );
        const g2 = new gaussianWindow(sigma2,
            {
                N: signalNumPoints,
                L: signal.getDuration()
            }
        );

        analysisController = new transformManager(
            signal, g1,
            {
                N: signalNumPoints,
                window2: g2,
                timeRate: timeRate,
                freqRate: freqRate,
                padding: padding,
                useTwoWindows: useTwoWindows,
                denoiseFactor: denoiseFactor,
                isProcessed: showProcessed
            }
        );

        // Signal, window and Gabor transform plots.

        // Window plot
        plots.get('window').update(g1,
            {
                signal: signal,
                N: signalNumPoints,
                useTwoWindows: useTwoWindows,
                window2: g2,
                showSignal: showSignal,
                showAmplitudes: showAmplitudes,
                showWindow1: showWindow1,
                showWindow2: showWindow2
            }
        );

        // Gabor transform plot
        plots.get('gabor')?.leave();
        plots.set('gabor', new gaborPlot('gabor', analysisController,
            {
                useTwoWindows: useTwoWindows,
                timeRate: timeRate,
                freqRate: freqRate,
                isEditable: isEditable.current,
                selectionArea: selectionArea
            }
        ));

        drawFourier();

        // Synthesis
        plots.get('synthesis').update(analysisController.synthesizeSignal());

        sizes = getSizes();
    }

    /**
     * Fourier transform plot.
     */
    const drawFourier = () => {
        plots.set('fourier', new fourierPlot('fourier', analysisController,
            {
                freqRate: fourierFreqRate,
                power: fourierPower,
                scale: fourierScale,
                visibility: fourierVisible.current,
                movability: fourierMovable,
                position: fourierPosition,
            }
        ));
    }

    // On window resize
    let sizes;
    const getSizes = () => canvases.map(canvas => canvas.offsetWidth + "x" + canvas.offsetHeight).join() + window.devicePixelRatio;

    window.onresize = () => {
        // On a phone the page changes its height while it scrolls, and the plots do not
        if (getSizes() === sizes) return;
        sizes = getSizes();
        dpi = window.devicePixelRatio;

        plots.forEach(plot => {
            // Clear the canvas
            plot.clearPlot();
        });

        setLoadingStyle(true);

        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(() => {
            setLoadingStyle(false);

            plots.forEach(plot => {
                // Resize the after waiting (for better performances)
                plot.resizeCanvas();
                // Draws the plot
                plot.drawPlot();
            });
        }, waitTime);
    }

    // On theme change
    window.addEventListener("themechange", () => {
        plots.get('gabor')?.renew();
        plots.forEach(plot => plot.drawPlot());
    });

    // On window click (get focus)
    window.onclick = (e) => {
        e.target.focus();
        if (e.target.id.localeCompare("canvas-fourier") == 0) {
            canvases[1].classList.add('focused');
            canvases[2].classList.add('focused');
        } else {
            canvases[1].classList.remove('focused');
            canvases[2].classList.remove('focused');
        }
    }

    function setLoadingStyle(isLoading, opacity = 0) {
        if (isLoading) {
            canvases.forEach((canvas, i) => {
                // Hides the canvases
                canvas.style.opacity = (i != 2) ?
                    opacity : (fourierVisible.current ? 0.2 : 0);
                canvas.style.visibility = "hidden";
            });

            loaders.forEach(loader => {
                // Displays the loader while waiting
                loader.style.opacity = 1;
                loader.style.visibility = "visible";
                loader.style.animationPlayState = "running";
            });
        } else {
            canvases.forEach((canvas, i) => {
                // Displays the canvases
                canvas.style.opacity = (i != 2) ?
                    1 : (fourierVisible.current ? 1 : 0);
                canvas.style.visibility = "visible";
            });

            loaders.forEach(loader => {
                // Hides the loader
                loader.style.opacity = 0;
                loader.style.visibility = "hidden";
                loader.style.animationPlayState = "paused";
            });
        }
    }

    /*_______________________________________
    |   Zoom
    */

    const wholeViewButton = document.getElementById("whole-view");

    let drawing;

    plotView.onchange = () => {
        wholeViewButton.disabled = plotView.isWhole("time") && plotView.isWhole("frequency");
        document.body.classList.toggle("zoomed", !wholeViewButton.disabled);
        document.body.classList.toggle("zoomed-frequency", !plotView.isWhole("frequency"));
        cancelAnimationFrame(drawing);
        drawing = requestAnimationFrame(() => {
            plots.forEach(plot => plot.drawPlot());
            placePlayheads();
        });
    }

    wholeViewButton.onclick = () => plotView.reset();

    plotView.addGestures(canvases[0], ["time"], () => !movableWindows[0] && !movableWindows[1]);
    plotView.addGestures(canvases[1], ["time", "frequency"], () => !isEditable.current);
    plotView.addGestures(canvases[2], ["time", "frequency"], () => !fourierMovable);
    plotView.addGestures(canvases[3], ["time"], () => true);

    /*_______________________________________
    |   Player
    */

    const playButtons = [...document.querySelectorAll("[data-play]")];
    const playheads = [...document.querySelectorAll(".playhead")];

    /**
     * Position of the music, from 0 to 1. Nothing if it is not playing.
     */
    let playingPosition;

    const placePlayheads = () => {
        const x = playingPosition === undefined ? -1 : plotView.toPlot("time", playingPosition);
        playheads.forEach(playhead => {
            playhead.hidden = x < 0 || x > 1;
            playhead.style.left = x * 100 + "%";
        });
    }
    placePlayheads();

    player.onmove = (position) => {
        playingPosition = position;
        placePlayheads();
        sheet.follow(position);
    }

    player.onchange = (name) => {
        playButtons.forEach(button => {
            const isPlaying = button.dataset.play === name;
            setIcon(button, isPlaying ? "stop" : "play");
            button.title = isPlaying ? "Stop" : "Play";
            button.setAttribute("aria-label", button.title);
            button.classList.toggle("playing", isPlaying);
        });
    }

    playButtons.forEach(button => button.onclick = () => player.toggle(button.dataset.play, analysisController));

    /*_______________________________________
    |   Inputs for the plots
    */

    /**
     * Textarea for the music sheet
     */
    let textarea = document.getElementById("music-sheet");

    // Textarea height auto-adjust
    textarea.setAttribute("style",
        "height:" + textarea.scrollHeight + "px; overflow-y:hidden;");
    textarea.addEventListener("input", OnInput, false);

    function OnInput() {
        this.style.height = "auto";
        this.style.height = this.scrollHeight + "px";
    }

    // The font can come later, and the width can change
    const fitTextarea = () => OnInput.call(textarea);
    document.fonts.ready.then(fitTextarea);
    window.addEventListener("resize", fitTextarea);

    // The same notes on the staves
    const sheet = musicSheetEditor(document.getElementById("sheet"), (text) => {
        textarea.value = musicSheet = text;
        fitTextarea();
        markTrack();
        changePlot();
    });
    sheet.setText(textarea.value);
    textarea.addEventListener("input", () => {
        sheet.setText(textarea.value, true);
        markTrack();
    });

    // Examples: what was typed to have them still works
    const firstSheet = textarea.value;
    const firstValues = {};
    document.getElementById("examples").onclick = (e) => {
        const sheet = e.target.dataset.sheet;
        if (!sheet) return;
        if (sheet == "chord") {
            // Everything as it was at the start
            plotInputs.forEach((input, id) => input.value = firstValues[id]);
            useTwoWindows = false;
        }
        textarea.value = sheet == "chord" ? firstSheet : sheet;
        plotView.reset();
        textarea.onchange();
        fitTextarea();
        markTrack();
    }

    /**
     * Marks the ready track that is there, if it was not changed.
     */
    const tracks = [...document.querySelectorAll("#examples button")];
    const markTrack = () => tracks.forEach(button => {
        button.setAttribute("aria-pressed", sheet.isSame(textarea.value, musicManager.getMusicSheet(button.dataset.sheet) || firstSheet));
    });

    // Sets listeners for textarea
    textarea.onchange = () => {
        const textareaValue = textarea.value.toLowerCase();
        musicSheet = musicManager.getMusicSheet(textareaValue);

        if (typeof musicSheet === 'undefined') {
            musicSheet = textareaValue;
        } else {
            if (textarea.value == "bach toccata") {
                // Change parameters for Bach's toccata
                plotInputs.get('time-scale').value = 2;
                plotInputs.get('volume').value = 2;
                plotInputs.get('noise').value = 0;
                plotInputs.get('sigma-1').value = 2;
                plotInputs.get('sigma-2').value = 0.5;
                useTwoWindows = true;
                plotInputs.get('zoom').value = 0.15;
            } else if (textarea.value == "ode to joy") {
                // Change parameters for Bach's toccata
                plotInputs.get('time-scale').value = 12;
                plotInputs.get('volume').value = 1;
                plotInputs.get('noise').value = 0.05;
                plotInputs.get('sigma-1').value = 0.5;
                plotInputs.get('sigma-2').value = 2;
                useTwoWindows = true;
                plotInputs.get('zoom').value = 0.5;
            }

            // Updates the textarea value
            textarea.value = musicSheet;

            // Updates the textarea height
            textarea.style.height = "auto";
            textarea.style.height = textarea.scrollHeight + "px";
        }

        sheet.setText(musicSheet);
        fitTextarea();
        markTrack();
        changePlot();
    }

    /**
     * Ids of input boxes for the plots.
     */
    let inputIds = [
        'signal-num-points', 'time-scale', 'base-freq', 'volume', 'exp-power', 'noise',
        'sigma-1', 'sigma-2',
        't-rate', 'f-rate', 'zoom',
        'fourier-power', 'fourier-scale',
        'denoise', 'tempo'
    ];

    /**
     * Input boxes for the plots.
     */
    let plotInputs = new Map();

    // Creates the input map
    inputIds.forEach((id) => {
        plotInputs.set(id, document.getElementById(id));
    });

    // Sets listeners for input boxes: a new value is used as soon as it is there
    plotInputs.forEach((input, id) => {
        firstValues[id] = input.value;
        let used = input.value;
        let waiting;

        const use = () => {
            clearTimeout(waiting);
            // Not a number: back to the last one
            if (!Number.isFinite(parseFloat(input.value.replace(",", ".")))) input.value = used;
            input.value = parseFloat(input.value.replace(",", "."));
            if (input.value == used) return;
            used = input.value;
            change(id);
        }

        input.onchange = use;
        input.onfocus = () => {
            used = input.value;
            input.select();
        }
        input.onkeydown = (e) => {
            if (e.code === "Enter") {
                use();
            } else if (e.code === "ArrowUp" || e.code === "ArrowDown") {
                // The arrows change it a little
                e.preventDefault();
                const step = +input.dataset.step * (e.code === "ArrowUp" ? 1 : -1);
                input.value = Math.max(0, +(parseFloat(input.value) + step).toFixed(3));
                clearTimeout(waiting);
                waiting = setTimeout(use, 250);
            }
        }
    });

    /**
     * Sliders: each one moves with its box. With "data-log" they give the same room to small and large values.
     */
    const sliders = [...document.querySelectorAll(".slider")].map(slider => {
        const box = plotInputs.get(slider.dataset.for);
        const isLog = slider.dataset.log !== undefined;
        const min = +slider.min, max = +slider.max, step = +slider.step;
        if (isLog) [slider.min, slider.max, slider.step] = [0, 1, .001];

        const place = () => {
            const value = constrain(+box.value, min, max);
            slider.value = isLog ? Math.log(value / min) / Math.log(max / min) : value;
            slider.style.setProperty("--at", (slider.value - slider.min) / (slider.max - slider.min));
        }

        slider.oninput = () => {
            const value = isLog ? min * Math.pow(max / min, slider.value) : +slider.value;
            box.value = +(Math.round(value / step) * step).toFixed(3);
            place();
            change(box.id);
        }

        return { place };
    });

    /**
     * Uses a new value.
     */
    const change = (id) => {
        if (id === "denoise") {
            // Only the filter changes: what was cut stays
            player.stop();
            updateInputBoxes();
            analysisController.setDenoiseFactor(denoiseFactor);
            toggleProcessed(true);
            useProcessed();
        } else if (id === "fourier-power" || id === "fourier-scale") {
            updateInputBoxes();
            if (!fourierVisible.current) fourierVisibilityButton.onclick();
            drawFourier();
        } else if (id === "tempo") {
            updateInputBoxes();
        } else {
            changePlot();
        }
    }

    /**
     * Updates the input boxes and the respective variables.
     */
    function updateInputBoxes() {
        // Signal
        signalNumPoints = constrain(getInputNumber(plotInputs, 'signal-num-points'), 100, 5000);
        timeScale = constrain(getInputNumber(plotInputs, 'time-scale'), 0, Infinity);
        baseFreq = constrain(getInputNumber(plotInputs, 'base-freq'), 0, Infinity);
        volume = constrain(getInputNumber(plotInputs, 'volume'), 0, Infinity);
        expPower = constrain(getInputNumber(plotInputs, 'exp-power'), 0, Infinity);
        noiseFactor = getInputNumber(plotInputs, 'noise');

        // Window
        sigma1 = getInputNumber(plotInputs, 'sigma-1');
        sigma2 = getInputNumber(plotInputs, 'sigma-2');
        secondWindowButton.title = useTwoWindows ? "Remove the second window" : "Add a second window";
        setIcon(secondWindowButton, useTwoWindows ? "remove" : "add");
        secondWindowControls.hidden = !useTwoWindows;

        // Gabor
        timeRate = constrain(Math.round(getInputNumber(plotInputs, 't-rate')), 1, Infinity);
        freqRate = constrain(Math.round(getInputNumber(plotInputs, 'f-rate')), 1, Infinity);
        padding = getInputNumber(plotInputs, 'zoom');

        // Fourier
        fourierScale = constrain(getInputNumber(plotInputs, 'fourier-scale'), 0, 1);
        fourierPower = getInputNumber(plotInputs, 'fourier-power');
        fourierFreqRate = freqRate;

        // Processing and synthesis
        denoiseFactor = constrain(getInputNumber(plotInputs, 'denoise'), 0, 1);

        // Sound
        player.setTempo(constrain(getInputNumber(plotInputs, 'tempo'), 10, 600));

        sliders.forEach(slider => slider.place());
    }

    /**
     * Time taken by the last update, in milliseconds, and the wait for the next one.
     */
    let lastTime = 0;
    let waitingChange;

    /**
     * Update plot when input boxes change: at once, or after the loader when it takes long.
     */
    function changePlot() {
        player.stop();
        clearTimeout(waitingChange);
        const isSlow = lastTime > 100;
        if (isSlow) setLoadingStyle(true, 0.15);

        waitingChange = setTimeout(() => {
            const start = performance.now();
            publicAPIs.update();
            lastTime = performance.now() - start;
            if (isSlow) setLoadingStyle(false);
        }, isSlow ? 150 : 0);
    }

    /**
     * Changes the icon of a button.
     * @param {*} button Button.
     * @param {String} name Name of the icon, in index.html.
     */
    const setIcon = (button, name) => button.querySelector("use").setAttribute("href", "#icon-" + name);

    /**
     * Shows if a button is on or off.
     * @param {*} button Button.
     * @param {Boolean} on True if on, false otherwise.
     */
    const press = (button, on) => {
        button.setAttribute("aria-pressed", on);
        if (button.querySelector(".eye")) setIcon(button, on ? "eye" : "eye-off");
    }

    windowMoveButtons.forEach((button, index) => {
        press(button, movableWindows[index]);
        button.onclick = () => {
            movableWindows[index] = !movableWindows[index];
            press(button, movableWindows[index]);
        }
    });

    secondWindowButton.onclick = () => {
        useTwoWindows = !useTwoWindows;
        showWindow2 = true;
        press(window2VisibilityButton, true);
        changePlot();
    }

    /**
     * Returns if the window corresponding to the index is movable, false otherwise.
     * @param {Number} index Index of the window.
     * @returns True if the window is movable, false otherwise.
     */
    publicAPIs.isWindowMovable = (index) => {
        return movableWindows[index];
    }

    // Listeners for the windows positions reset button
    resetWindowsButton.onclick = () => {
        plots.get("window").resetWindowPositions();
    }

    // Sets listener for the Fourier visibility button
    fourierVisibilityButton.onclick = () => {
        if (!isEditable.current) {
            toggleFourier(!fourierVisible.current, fourierMovable);

            if (fourierVisible.current) {
                isEditable.previous = isEditable.current;
                toggleEdit(false);
            } else {
                toggleEdit(isEditable.previous);
            }
        }
    }

    /**
     * Shows or hides the Fourier plot.
     * @param {Boolean} visible True if the Fourier plot is visible, false otherwise.
     */
    const toggleFourier = (visible, movable) => {
        fourierVisible.current = visible;
        fourierMovable = movable;

        canvases[2].style.opacity = visible ? 1 : 0;
        canvases[2].style.visibility = visible ? "visible" : "collapse";
        plots.get("fourier").setVisibility(visible);
        plots.get("fourier").setMovability(movable);

        press(fourierVisibilityButton, visible);
        press(fourierMoveButton, movable);
        fourierMoveButton.disabled = !visible;
        document.body.classList.toggle("placing", visible && movable);
    }

    fourierMoveButton.onclick = () => {
        toggleFourier(fourierVisible.current,
            fourierVisible.current ? (fourierMovable ? false : true) : fourierMovable);
    }

    resetFourierButton.onclick = () => {
        plots.get("fourier").resetFourierPosition();
    }

    /**
     * Set the position of the transform transform in the plot.
     * @param {Number} position THe position ∈ [0,1].
     */
    publicAPIs.setFourierPosition = (position) => {
        fourierPosition = position;
    }

    /**
     * Shows or hides the processed spectrogram.
     * @param {Boolean} visible True if the processed spectrogram is visible, false otherwise.
     */
    const toggleProcessed = (visible) => {
        showProcessed = visible;

        press(processedButton, visible);
    }

    processedButton.onclick = () => {
        player.stop();
        toggleProcessed(!showProcessed);
        setTimeout(useProcessed, 50);
    }

    /**
     * Draws the spectrogram, and the signal made from it, with or without the filter.
     */
    const useProcessed = () => {
        plots.get('gabor').setProcessedVisibility(showProcessed);
        plots.get('gabor').drawPlot();
        plots.get('synthesis').update(analysisController.synthesizeSignal());
    }

    /**
     * Make the spectrogram editable or not.
     * @param {Boolean} editable True if the spectrogram is editable, false otherwise.
     */
    const toggleEdit = (editable) => {
        isEditable.current = editable;

        press(editButton, editable);
        document.body.classList.toggle("selecting", editable);

        selectionArea.style.visibility = "collapse";
        publicAPIs.setCuttable(false);
    }

    editButton.onclick = () => {
        toggleEdit(isEditable.current ? false : true);
        plots.get('gabor').setEditable(isEditable.current);

        if (isEditable.current) {
            fourierVisible.previous = fourierVisible.current;
            toggleFourier(false, fourierMovable);
        } else {
            toggleFourier(fourierVisible.previous, fourierMovable);
        }
    }

    cutButton.onclick = () => {
        if (isEditable.current) {
            player.stop();
            setTimeout(function () {
                plots.get('gabor').cutArea();
                plots.get('gabor').drawPlot();
                plots.get('synthesis').update(analysisController.synthesizeSignal());
                plots.get('synthesis').drawPlot();
            }, 50);
        }
    }

    /**
     * There is something to cut, or not.
     */
    publicAPIs.setCuttable = (cuttable) => {
        cutButton.disabled = !cuttable;
    }

    amplitudesButton.onclick = () => {
        showAmplitudes = !showAmplitudes;
        press(amplitudesButton, showAmplitudes);
        plots.get('window').setAmplitudesVisibility(showAmplitudes);
        plots.get('window').drawPlot();
        plots.get('synthesis').setAmplitudesVisibility(showAmplitudes);
        plots.get('synthesis').drawPlot();
    }

    signalVisibilityButton.onclick = () => {
        showSignal = !showSignal;
        press(signalVisibilityButton, showSignal);
        plots.get('window').setSignalVisibility(showSignal);
        plots.get('window').drawPlot();
    }

    window1VisibilityButton.onclick = () => {
        showWindow1 = !showWindow1;
        press(window1VisibilityButton, showWindow1);
        plots.get('window').setWindow1Visibility(showWindow1);
        plots.get('window').drawPlot();
    }

    window2VisibilityButton.onclick = () => {
        if (useTwoWindows) {
            showWindow2 = !showWindow2;
            press(window2VisibilityButton, showWindow2);
            plots.get('window').setWindow2Visibility(showWindow2);
            plots.get('window').drawPlot();
        }
    }

    refreshButton.onclick = () => {
        musicSignal.renewNoise();
        changePlot();
    }

    /**
     * Converts the input value to float and sets the input box value.
     * @param {*} id Id of the input box. 
     * @returns Returns the float value of the input box.
     */
    const getInputNumber = (inputsMap, id) => {
        let newValue = parseFloat(inputsMap.get(id).value);
        inputsMap.get(id).value = newValue;
        return newValue;
    }

    return publicAPIs;
}