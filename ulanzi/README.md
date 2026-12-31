# Soundboard for Ulanzi decks (beta)

**Not tested on a real Ulanzi deck yet.** It was tested on a simulated Ulanzi Studio only. If something does not work, please [open an issue](https://github.com/cherry-terry/ajazz-soundboard/issues/new) and name your model.

## Install

1. Download [Soundboard-Ulanzi-beta.zip](https://github.com/cherry-terry/ajazz-soundboard/releases/latest/download/Soundboard-Ulanzi-beta.zip) and unpack it.
2. Quit Ulanzi Studio completely.
3. Copy the `com.ulanzi.diysoundboard.ulanziPlugin` folder to
   `%APPDATA%\Ulanzi\UlanziDeck\Plugins\`
4. Start Ulanzi Studio and drag actions from the **Soundboard** category onto your keys or dials.

Needs Windows 10 or 11 and Ulanzi Studio. Made for the D200, D200H, D200X and Dial.

## Notes

- Sound Picker and Sounds Volume work on the dials of the D200X and Dial: turn to choose or change, press to play or mute. Sound Picker needs a dial.
- Sounds in your microphone need VB-CABLE, see the [main README](../README.md#1-install-vb-cable).
- Use one version at a time: if Stream Dock also runs Soundboard, close it, or your voice goes into VB-CABLE twice.
- Shared settings are kept in `.soundboard-ulanzi.json` in your user folder.
- `com.ulanzi.diysoundboard.ulanziPlugin` is the source of the same plugin.
