# Tempo Translate

A Max for Live device that converts BPM into note lengths (ms) or frequencies (Hz) and automatically applies those values to parameters on other devices.

**[Download](https://github.com/alex7kom/M4L-Tempo-Translate/releases/download/1.0/Tempo.Translate.1.0.zip)**

## Why it is useful

Many devices have parameters specified in ms or Hz, but often it makes more sense to sync these parameters to your project's tempo. A common example is Limiter: its Release param is in ms and syncing it to a specific note length often sounds cleaner. Usually you have to calculate the value manually and remember to update it every time you change the project tempo.

Enter Tempo Translate.

![Tempo Translate](./demo.gif)

## How it works

The device scans how values translate from `value` to `display_value` and constructs inverse functions that convert actual values back into `value`. Those values are then sent through `live.remote~`.

## Prior art

This device is heavily inspired by [Tuneform's BPM to MS Calculator](https://tuneform.com/tools/time-tempo-bpm-to-milliseconds-ms) and [killihu's BPM Converter](https://killihu.com/bpm-converter/). Both are excellent, use them if you need more control.

## Known issues

- May not work with every device (please report any issues, though I probably won't be able to fix problems with paid third-party devices)
- If the device with the mapped parameter is deleted, the Tempo Translate UI will not update automatically

## AI disclosure

This device would not be possible without math functions provided by Google AI Mode.

## License

MIT
