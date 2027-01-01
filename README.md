# A Gabor Transform Implementation

This simple implementation of the Gabor transform (or short time Fourier transform, STFT) allows a musical signal to be analyzed via its spectrogram. Moreover, it is possible to use two windows to analyze the signal.

Live app: [bradwave.github.io/gabor](https://bradwave.github.io/gabor/) · Companion to my [master's thesis presentation](https://github.com/Bradwave/masterthesis).

Drag on the first plot to move the window. Every value is used as soon as it changes; the up and down arrows change it a little.

**Zoom**: two fingers, or ctrl and the wheel, on any of the three plots; the thin lines beside and below them show what is in view, and can be dragged. Once the zoom stops, the spectrogram is computed again for the part that is shown.

**Notes**: the text and the staves are the same music, and each follows the other. On the staves, press on an empty place to add a note, drag a note up or down to change it, and use the buttons for its length, sharps, flats, pauses and volume. There are two staves at most, treble and bass; more voices can only be written in the text. Octaves go below zero too (`a-1`), and a small 8 or 15 over the bass clef means that the notes sound one or two octaves higher than they are written.

**Sound**: the signal, or the one made again from the spectrogram, without what was filtered or cut. Notes are sped up to be heard: the first `a` is at 220 Hz with `pitch` 1. `tempo` is the number of notes of length 1 in a minute, and only changes the sound.

- `signal`: the notes are written as `[note octave/length:volume …]`, with `_` for a pause; each `[ ]` is a voice. `length`, `pitch`, `volume`, `noise`, `edges` (how sharply a note starts and ends) and `points` (how many are sampled) change all of them.
- `window`: `width` is the standard deviation of the window; `second` adds another one.
- `gabor`: `time step` and `freq. step` set how fine the spectrogram is, `room` the space left around the notes.
- `fourier`: the Fourier transform, over the spectrogram.
- `synthesis`: the signal made again from the spectrogram. `denoise` and `filter` take away what is weak, `select` and `cut` a part of it.
