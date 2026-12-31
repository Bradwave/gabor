# A Gabor Transform Implementation

This simple implementation of the Gabor transform (or short time Fourier transform, STFT) allows a musical signal to be analyzed via its spectrogram. Moreover, it is possible to use two windows to analyze the signal.

Live app: [bradwave.github.io/gabor](https://bradwave.github.io/gabor/) · Companion to my [master's thesis presentation](https://github.com/Bradwave/masterthesis).

Drag on the first plot to move the window. Every value is used as soon as it changes; the up and down arrows change it a little.

- `signal`: the notes are written as `[note octave/length:volume …]`, with `_` for a pause; each `[ ]` is a voice. `length`, `pitch`, `volume`, `noise`, `edges` (how sharply a note starts and ends) and `points` (how many are sampled) change all of them.
- `window`: `width` is the standard deviation of the window; `second` adds another one.
- `gabor`: `time step` and `freq. step` set how fine the spectrogram is, `zoom` the room around the notes.
- `fourier`: the Fourier transform, over the spectrogram.
- `synthesis`: the signal made again from the spectrogram. `denoise` and `filter` take away what is weak, `select` and `cut` a part of it.
