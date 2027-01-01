<div align="center">

![Soundboard for Ajazz AKP03E and Stream Dock: play sounds into your mic while you talk](screenshots/soundboard-social-banner.jpg)

# 🎺 Soundboard

**Play short sounds into your microphone from your Stream Dock. Applause, an air horn or your own jingle go into any game or voice chat, while your voice keeps working.**

Made for the Ajazz AKP03E. Also for MiraBox, VSDinside and [Fifine AmpliGame D6](#which-devices-work), which use the same app. There are also versions for [Elgato Stream Deck](elgato) and, in beta, for [Ulanzi decks](ulanzi).

[![Download](https://img.shields.io/badge/⬇_Download-ZIP-2ecc71?style=for-the-badge)](https://github.com/cherry-terry/ajazz-soundboard/releases/latest)
[![Live demo](https://img.shields.io/badge/▶_Live_demo-deck.k10pixel.com-f3fe39?style=for-the-badge)](https://deck.k10pixel.com/?app=soundboard)
[![Downloads](https://img.shields.io/github/downloads/cherry-terry/ajazz-soundboard/total?style=for-the-badge&label=downloads&color=2ecc71)](https://github.com/cherry-terry/ajazz-soundboard/releases)
[![Report a problem](https://img.shields.io/badge/Report_a_problem-GitHub-ff6b5e?style=for-the-badge)](https://github.com/cherry-terry/ajazz-soundboard/issues/new)

![Device](https://img.shields.io/badge/device-Ajazz_AKP03E_%7C_any_Stream_Dock-3ddc84)
![Platform](https://img.shields.io/badge/platform-Windows_10%2F11-0078d4)
![Needs](https://img.shields.io/badge/needs-VB--CABLE_(free)-ffd21f)
[![Elgato](https://img.shields.io/badge/Elgato_Stream_Deck-supported-3ddc84)](elgato)
[![Ulanzi](https://img.shields.io/badge/Ulanzi-beta-f3fe39)](ulanzi)
![License](https://img.shields.io/github/license/cherry-terry/ajazz-soundboard)

<img src="screenshots/keys.png" alt="Soundboard keys on the Ajazz AKP03E: sounds, countdown, stop key, sound picker and volume" width="820">

</div>

---

## ✨ Features

- 🎙️ **Your voice and the sound together**: others hear both, as if they came from one microphone.
- 🎮 **Works in any program with a microphone setting**: games, Discord, OBS, a voice recorder.
- 🗣️ **Sounds step back while you talk**: they drop to 60% and come back when you stop. Set 80, 60, 40 or 20%, or turn it off.
- 👂 **Listen first**: hold a key to hear the sound alone, others hear nothing.
- 🎛️ **Knobs**: one picks and plays a sound, others set the volume for them and for you.
- 📊 **Even loudness**: a quiet clip and a loud one play at the same level, without distortion or clicks.
- 🎨 **Your look**: a track number, one of 18 icons or your own picture, and any LED color.
- 📁 **MP3, WAV and FLAC**, straight from your disk.
- 🔌 **Finds its way back**: unplug the headset, plug it in again and the sound returns by itself.

## Which devices work

| Device | Knobs | Status |
|---|---|---|
| Ajazz AKP03E | 3 | Tested |
| Other Ajazz, MiraBox and VSDinside devices with the Stream Dock app | depends on the model | Should work, not tested |
| Fifine AmpliGame D6 with the fifine Control Deck app | none | Should work, not tested |
| Elgato Stream Deck | only Stream Deck + | [Works](elgato), tested with Stream Deck Mobile |
| Ulanzi D200, D200H, D200X, Dial | only D200X and Dial | [Beta](ulanzi), not tested on a device |

### No knobs on your device?

Put each sound on its own **Sound** key, and everything else works except two things:

| What you want | With a knob | With keys only |
|---|---|---|
| Choose a sound from a list | Turn **Sound Picker** | Not available, use one **Sound** key per sound |
| Change the volume of the sounds | Turn **Sounds Volume** | Not available |
| Mute the sounds | Press **Sounds Volume** | Tap **Sounds Volume** |

## 📦 Installation

### 1. Install VB-CABLE

[VB-CABLE](https://vb-audio.com/Cable/) is a free virtual microphone by VB-Audio. The plugin sends your voice and the sounds into it.

1. Download it from [vb-audio.com/Cable](https://vb-audio.com/Cable/) and unpack the archive.
2. Run `VBCABLE_Setup_x64.exe` **as administrator** and restart the PC.
3. If Windows made the cable your default device, set your own headphones and microphone as default again in **Settings → System → Sound**.

### 2. Install the plugin

#### Ajazz, MiraBox, VSDinside and Fifine

> [!IMPORTANT]
> Quit Stream Dock completely, including the tray icon, before copying files.

1. Download the ZIP from the [latest release](https://github.com/cherry-terry/ajazz-soundboard/releases/latest) and unpack it.
2. Copy the `com.diy.soundboard.sdPlugin` folder to
   `%APPDATA%\HotSpot\StreamDock\plugins\`
3. Start Stream Dock. The actions are in the **Soundboard** category of the action list.

On a Fifine D6 the app is called **fifine Control Deck** (3.10.188 or newer). The folder and the steps are the same.

#### Elgato Stream Deck

1. Download [com.diy.soundboard.streamDeckPlugin](https://github.com/cherry-terry/ajazz-soundboard/releases/latest/download/com.diy.soundboard.streamDeckPlugin).
2. Double-click the file and confirm the installation in the Stream Deck app.
3. Drag actions from the **Soundboard** category onto your keys, or onto the dials of a Stream Deck +.

Needs Windows and the Stream Deck app 7.1 or newer. If something does not work, please [open an issue](https://github.com/cherry-terry/ajazz-soundboard/issues/new).

**Stream Deck +** shows every dial on the touch strip. Turn a dial to choose a sound or change the volume. Press it, or tap the strip, to play or mute.

<img src="screenshots/elgato-touch-strip.png" alt="Touch strip of Stream Deck +: chosen sound, countdown, volume and mute" width="820">

#### Ulanzi (beta)

1. Download [Soundboard-Ulanzi-beta.zip](https://github.com/cherry-terry/ajazz-soundboard/releases/latest/download/Soundboard-Ulanzi-beta.zip) and unpack it.
2. Quit Ulanzi Studio completely.
3. Copy the `com.ulanzi.diysoundboard.ulanziPlugin` folder to
   `%APPDATA%\Ulanzi\UlanziDeck\Plugins\`
4. Start Ulanzi Studio and drag actions from the **Soundboard** category onto your keys or dials.

Needs Windows 10 or 11 and Ulanzi Studio. Tested on a simulated Ulanzi Studio only: if something does not work, please [open an issue](https://github.com/cherry-terry/ajazz-soundboard/issues/new) and name your model.

### 3. Set it up

1. Drag **Sound** onto a key and choose a file.
2. Open **Microphone setup** in the key's settings and pick **your real microphone**. With a webcam or a second microphone connected, do not leave it on *Windows default*.
3. In the game or voice chat, choose **CABLE Output** as the microphone (input device).

To check it, open **Sound Recorder** in Windows, choose CABLE Output, record yourself while a sound plays and listen back.

> [!NOTE]
> While Stream Dock (or Stream Deck) is closed, CABLE Output is silent. Switch the game back to your real microphone if you are not using the plugin.

## 🎛️ Actions

| Action | Where | Tap / press | Hold (0.5 s) | Turn |
|---|---|---|---|---|
| **Sound** | Key | Play, tap again to stop | Hear it alone | — |
| **Stop All** | Key | Stop the sound | Same as tap | — |
| **Sound Picker** | Knob | Play or stop the chosen sound | Hear it alone | Choose a sound |
| **Sounds Volume** | Key, knob | Mute / unmute | Same as tap | Change the volume. Turning up unmutes |

One sound plays at a time: a new one replaces the one before.

A **Sound** key can also start again from the beginning on every tap, or play only while you hold it. **Sound Picker** takes the sound keys on the current page or every sound in a folder. **Sounds Volume** controls what others hear or what you hear in your headphones.

### Key states

| Looks like | Meaning |
|---|---|
| Seconds and a glowing bar | The sound is playing, this much is left |
| **ONLY ME** | It plays in your headphones, others do not hear it |
| **no cable** | VB-CABLE was not found, so sounds play only in your headphones |
| Red microphone in the corner | Your microphone was not found. Others hear the sounds but not your voice |
| **NO FILE** | The file was moved or deleted, choose it again |
| **BAD FILE** | The file is not MP3, WAV or FLAC, or is damaged |

## ⚙️ Settings

<img src="screenshots/settings.png" alt="Settings of the Sound, Sound Picker and Sounds Volume actions" width="820">

**Microphone setup** is shared by all Soundboard keys:

| Setting | |
|---|---|
| My microphone | Your real microphone |
| My headphones | Where you hear the sounds yourself |
| Virtual cable | *Automatic* finds VB-CABLE |
| Lower sounds while I talk | On by default, down to 60% |
| Play sounds in my headphones too | On by default |

The setup is saved in Stream Dock, with a backup in `%USERPROFILE%\.soundboard-streamdock.json`.

## 🔧 How it works

```
your microphone ──┐
                  ├─► sbhelper.exe ─► CABLE Input ═ CABLE Output ─► game, Discord
sound file ───────┘         └─► your headphones (the sound only)
```

`bin\sbhelper.exe` mixes the two through the standard Windows audio interface (WASAPI). It starts and stops with the plugin and opens your microphone only while VB-CABLE is there. Nothing is recorded or sent over the internet. The plugin does not touch the game and never presses its keys.

## 🛠️ Troubleshooting

Something does not work, or you have an idea? [Write to me on GitHub](https://github.com/cherry-terry/ajazz-soundboard/issues/new): name your device, the plugin version and what happened.

| Problem | Fix |
|---|---|
| Others hear nothing | Choose **CABLE Output** as the microphone in the game or chat, not CABLE Input. |
| Others hear sounds but not my voice | Pick your real microphone in **Microphone setup**. |
| The voice comes from the webcam | Same: pick the right microphone instead of *Windows default*. |
| The game has no microphone setting | Make CABLE Output the default input in Windows while you play, and pick your real microphone in **Microphone setup**. |
| Push to talk | Hold the game's talk key while the sound plays. |
| Discord cuts the sounds | Turn off noise suppression (Krisp) in **User Settings → Voice & Video**. It removes everything that is not a voice. |
| No Soundboard category in Stream Dock | The `com.diy.soundboard.sdPlugin` folder must lie directly in `plugins`, not in one more folder. Then restart Stream Dock. |
| Keys show `…` | The helper didn't start. Your antivirus may have blocked `sbhelper.exe`: add the plugin folder to its exclusions. |

Plugin log: `com.diy.soundboard.sdPlugin\plugin\log\plugin.log`

> [!WARNING]
> Games and servers have their own rules about sounds in voice chat and about third-party programs. Check them before you use a soundboard there. You use it at your own risk.

No sounds ship with the plugin. Use files you have the right to play. Files longer than 2 minutes are cut at 2 minutes.

## 🌐 More plugins

More free, open-source plugins for the same devices:

| Plugin | What it does |
|---|---|
| 📈 [**Metrics**](https://github.com/cherry-terry/ajazz-system-metrics) | CPU, RAM, GPU, disk, network, battery and FPS, live on your keys |
| 🎧 [**Audio Profiles**](https://github.com/cherry-terry/ajazz-audio-profiles) | Switch speakers, headphones and microphones, mix programs, push to talk |
| 🎥 [**OBS Deck**](https://github.com/cherry-terry/obs-deck-v1.0.0) | Control OBS Studio: scenes, recording, streaming and sound |
| 🍅 [**Pomodoro**](https://github.com/cherry-terry/ajazz-pomodoro) | Focus timer: work, take a break, repeat |
| 🚛 [**ETS2 Dash**](https://github.com/cherry-terry/ajazz-ets2-dash) | Live telemetry and truck controls for Euro Truck Simulator 2 and American Truck Simulator |
| 💬 [**Slack Keys**](https://github.com/cherry-terry/ajazz-slack-keys) | Unread Slack messages, people, channels, your status and a notification pause |
| 🎵 [**Now Playing**](https://github.com/cherry-terry/ajazz-now-playing) | Control your music player: cover, track, volume and VU meter |
| 📅 [**Meeting Deck**](https://github.com/cherry-terry/ajazz-meeting-deck) | Google Meet, Zoom and Teams: next meeting, one-tap join, mic, camera and hand |
| 🎨 [**Icon Packs**](https://github.com/cherry-terry/ajazz-icon-packs) | 111 app icons for your keys in three styles, PNG and SVG |

Try them in the browser at [deck.k10pixel.com](https://deck.k10pixel.com/).

## 📄 License

[MIT](LICENSE). Not affiliated with Ajazz or VB-Audio.

[VB-CABLE](https://vb-audio.com/Cable/) is donationware by VB-Audio and is installed separately. The plugin includes [miniaudio](https://miniaud.io) (public domain / MIT-0) and [ws](https://github.com/websockets/ws) (MIT).
