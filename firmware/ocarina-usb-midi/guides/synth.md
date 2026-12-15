# Ocarina Synth

The [0.4.1 Mac preview](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.1) brings the sound editor and firmware tools together in **Ocarina Hero**. The synth runs on the NSX-261 and shapes the built-in speaker and headphone signal. Normal USB MIDI notes still go to your DAW. The 0.2.3 download and Qt installer provide Song Mode without the synth editor.

## Play a sound

1. Follow the [Mac setup guide](../macos/README.md) to try Synth 0.3.0 in RAM or install it. A temporary trial ends when you disconnect USB.
2. Open **Synth** on the Mac. The editor reads the current sound over MIDI. To edit in Ocarina Hero instead, open **Settings → Ocarina synth → Connect synth** in a browser supporting Web MIDI and allow SysEx. Use one editor at a time.
3. Choose Ocarina, Glass bell, Flute, Soft bass, Arcade or Reed. Select **Studio** on the Mac to see all twelve controls together. **Library** brings back the preset list.
4. Hold a note while changing the tone. Release and play again to hear changes to the start of the note. **Reset sound** restores the default live tone.

## Read the envelope

The gold outline shows how loud a note gets over time. The waveform inside shows how the oscillator changes shape as the envelope opens and closes. This illustration compresses long times and uses a fixed example hold. Read the sliders for exact values.

| Stage | What you hear |
| --- | --- |
| Attack | Time to reach the peak after a new note starts |
| Decay | Time from peak to the sustained level |
| Sustain | Level while you keep holding the note, as a percentage of peak |
| Release | Time to fade from the current level to silence when you let go |

Attack, decay and release run from 1 to 1024 ms in powers of two. Try Glass bell with its fast attack and low sustain. Raise sustain to hear the ringing tail become a steady tone.

## Shape the oscillator

- **Volume** scales the instrument output from 0 to 100%.
- **Blend** combines a sine with adjustable second and third harmonics. Sine, triangle, square and saw retain the blend settings for later. The firmware uses pitch-dependent wave tables for triangle, square and saw.
- **Vibrato** runs at 1–10 Hz with up to 50 cents of depth. Set depth to zero to check tuning.
- **Transpose** spans one octave either way. **Fine tune** spans ±50 cents. Both change local audio while outgoing MIDI retains the played note. The nominal reference is A4 at 440 Hz.

## Patch Selector

On supported firmware, choose **Patch Selector** under **Thumb pads**. In Zelda Free Play,
tap the left thumb pad for the previous patch or the right thumb pad for the next.
The order is Ocarina, Glass Bell, Flute, Soft Bass, Arcade and Reed, with wraparound.
From a custom sound, the right thumb starts at Ocarina and the left starts at Reed.
The pads work with the app closed. Use **Save to Ocarina** to keep the mode and
current sound across power cycles on firmware with preset storage.

## Octave Split

On USB Synth firmware that exposes **Octave Split**, it starts on and lowers the five left-hand note pads by an octave in Zelda Free Play. USB MIDI, the speaker and headphones play the same shifted notes. The right-hand pads keep their usual octave. Turn Octave Split off and choose **Save to Ocarina** to start in mirrored mode.

## Thumb pads

**Thumb pads** applies in Zelda Free Play on firmware that exposes the control.

| Setting | Left thumb | Right thumb |
| --- | --- | --- |
| Pitch Shift | Lower a held note one semitone | Raise a held note one semitone |
| Extra L/R | Play bass D (D3) | Play bass F (F3) |
| Octave Shift | Step down one octave | Step up one octave |
| Disabled | Inactive | Inactive |

Octave Shift moves both hands and stops at two octaves from the starting tuning in either direction. Each pad press steps once. The octave offset starts at zero after power-up or when switching thumb pad modes. **Save to Ocarina** stores the selected mode on firmware with preset storage. RAM trials keep it until unplugged.

## Keep your sound

**Save preset** on the Mac or the browser’s local save keeps a named copy in that editor. Export JSON and import it in the other editor to transfer a sound. Matching names replace a local copy. Export any presets from the separate trial app before switching.

**Save to Ocarina** stores the startup sound, including Octave Split on supported firmware. Keep USB connected until **Saved on Ocarina** appears. The preset name stays local. Choosing a preset, moving a slider or resetting the live sound does not write flash.

The persistent USB Synth firmware can save to an empty preset sector or use existing valid records. Older synth firmware requires a valid trial record. Use local presets if storage is unavailable or full. The firmware appends to sixteen pages without erasing them. The initial record leaves fifteen more saves. A failed check locks further writes. Reconnect and read the sound before retrying. Restoring HORI firmware preserves this region but removes synth playback.

See the [SysEx reference](../macos/trial/README.md#trial-protocol) for message bytes, parameter order and storage states.
