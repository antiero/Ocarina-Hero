# Ocarina Synth · RAM trial 3

Build locally with the Mac installer prerequisites and environment variables in [the Mac guide](../README.md). From macos run `bash trial/build.sh`. This produces a separate, locally signed Ocarina Synth app under build. Only the temporary probe is built. The loader only prepares and starts the RAM image. The synth itself can persist settings on an explicit Save to Ocarina request.

Select the official 0.77 updater. Reconnect the NSX-261 holding PLAY, release it and choose **Try synth**. The panel reads the current sound when the device returns. For the web editor, run the local Ocarina Hero site and choose **Settings → Ocarina synth → Connect synth** in Chrome. Allow MIDI with SysEx. Reload any older settings tab first.

Use Blend to mix the second and third harmonics. Other waveforms keep the blend values for later. Pitch changes affect the speaker only. Attack, decay and release are in milliseconds. Re-trigger a note to hear the full envelope. Unplugging ends the trial and loses unsaved changes. **Save…** keeps named presets in the browser or Mac user defaults. Export a JSON preset to move it between them. The two clients share the same factory bank.

## Startup sound

**Save to Ocarina** writes the twelve current settings, without the name, and checks the record twice. Keep USB connected until the editor shows **Saved on Ocarina**. Reset changes only the live sound. To make the reset persistent, save it too.

This local trial requires the previously verified Glass Bell record. It reads sixteen 256-byte pages in the VM sector beginning at 0x36000. It appends to blank pages only, with no erase. The initial record leaves 15 new saves. A missing or damaged record disables further writes. Startup keeps the last consecutive valid record. Reload trial 3 to hear the saved sound after unplugging. Installed firmware 0.2.3 cannot recall it.

## Trial protocol

USB MIDI cable 0, experimental ID 7D. Frame bytes in hex are `F0 7D 4F 48 03 command payload F7`. Query (00) and reset (02) take two zero bytes. Set (01) takes a zero-based index and value. Replace (04) and save (05) carry all twelve bytes. Save requires a match with the live tone. Reply (03) includes the twelve values followed by storage state (0 unavailable, 1 saved, 2 changed, 4 full, 5 verification failed) and remaining blank pages. A preset file contains a name and a values array in wire order. Each earlier trial uses a different version and needs a fresh RAM load.

| Index | Parameter | Encoding |
| --- | --- | --- |
| 0–2 | Volume, harmonic 2 and 3 | 0–100 |
| 3–4 | Attack, release | 0–10, powers of two ms |
| 5 | Waveform | 0 blend, 1 sine, 2 triangle, 3 square, 4 saw |
| 6 | Decay | 0–10, powers of two ms |
| 7 | Sustain | 0–100 |
| 8 | Vibrato rate | 0–9 for 1–10 Hz |
| 9 | Vibrato depth | 0–50 cents |
| 10 | Transpose | 0–24, centred at 12 semitones |
| 11 | Fine tune | 0–100, centred at 50 cents |
