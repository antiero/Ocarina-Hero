# Ocarina Hero · Octave Split RAM trial

Run `bash trial/build.sh` from macos with the [Mac prerequisites](../README.md). Open `build/Ocarina Hero Trial.app`, select the official 0.77 updater and reconnect while holding PLAY. Release PLAY and choose **Try synth**. Unplug to return to your installed firmware. The trial uses a separate Mac preset library and rejects all device save commands.

In free play, choose **Mirrored** (default) or **Octave Split**. The left small, pinky, ring, index and middle pads play D3, F3, A3, B3 and D4 in split mode. The right hand retains D4, F4, A4, B4 and D5. Thumbs still shift by a semitone. The speaker and MIDI output follow the same split. Synth transpose and fine tuning affect local audio only. The engine plays one note at a time. Overlapping hands keep the previous note until the fingering resolves. Songs are unchanged.

Use the Ocarina preset for the first listening test. Glass Bell applies an extra octave to local audio. Switch presets and verify that split mode stays selected. Both the mode and live edits reset on unplug.

Build with `python3 sdk-midi/build.py --ram --synth --split` from the firmware directory. Test with `cc -Isdk-midi -Isdk-midi/build-ram/split -fsanitize=address,undefined tools/test_split.c -lm -o /tmp/test_split && /tmp/test_split`. Trial command 06 takes 00 and mode (00 mirrored, 01 split). The reply uses status 8 or 9 respectively, with zero saves available. Use the trial editor because released editors reject these status values.

## Previous RAM trial 3

The following describes the earlier v3 build and its on-device saving behaviour.


Build locally with the Mac installer prerequisites and environment variables in [the Mac guide](../README.md). Use the build script from tag `mac-v0.3.1`. This produces a separate, locally signed Ocarina Synth app under build. Only the temporary probe is built. The loader only prepares and starts the RAM image. The synth itself can persist settings on an explicit Save to Ocarina request.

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


USB Synth firmware with persistent Octave Split accepts command 6 with payload
`00 00` (mirrored) or `00 01` (split). Command 0 with payload `00 01` opts
into extended replies. Their final data byte keeps the original count or USB
output mask in bits 0–4, sets bit 5 to advertise support, and uses bit 6 for
the live split state. The ordinary query `00 00` restores the legacy reply.
Send both queries in order to support older firmware.

For **Save to Ocarina**, append the expected split state to the twelve sound
values in command 5. Persistent firmware verifies the whole live sound and
split before saving. The RAM preview reports the live split but disables device
writes. Saving USB outputs preserves the previously saved split.

Thumb pad firmware accepts command `0A` with payload `00 mode`. Mode values
`00` through `03` select Pitch Shift, Extra L/R, Octave Shift and Disabled.
After the compatibility queries, send command `00` with payload `00 02`.
Supporting firmware appends the live thumb mode after the existing detail
byte in reply `03`. Command `0A` also enables that reply for the session.
Send query `00 03` after `00 02` to detect Patch Selector. Supporting firmware
sets bit 3 of the mode byte and accepts mode `04`. The low three bits carry
the live mode. Patch changes from the pads send an updated sound reply.
For Save to Ocarina, the expected settings byte is `split | (mode << 1)`.
Saving USB outputs preserves the previously saved thumb mode.
