# Ocarina Hero agent handover

This is the source repository. Work on the HORI Electric Ocarina of Time (NSX-261) under `firmware/ocarina-usb-midi`. The old Downloads kit was a staging area and may be absent. Start with `git status -sb`, keep existing user edits, and check the exact build and USB session before relying on historical results.

Keep the UI quiet. Prefer short labels, tooltips and accessibility labels. Keep files under 500 lines where practical. For browser changes run `npm test` and `npm run e2e` as applicable. The browser editor needs a Chromium browser with WebHID and Web MIDI.

## Firmware work starts in RAM

Use temporary RAM firmware for hardware experiments. Permanent installation, preset writes and **Save USB** change flash. Get explicit authorization before those operations. Some older synth RAM images can write preset flash on request. The audio and split trials described below are the write-free paths. Inspect the linked image and use the appropriate checked loader for the variant.

Build from the source checkout. This local SDK path was checked when writing this handover. On another machine use the layout documented in the [toolchain setup](firmware/ocarina-usb-midi/README.md#toolchain-setup).

```sh
cd /Users/ant/Documents/GitHub/Ocarina-Hero/firmware/ocarina-usb-midi
export OCARINA_SCRATCH="$HOME/.gemini/antigravity/brain/e2e30233-6c1a-45df-99fd-6aa87253595d/scratch"
python3 sdk-midi/build.py --ram --synth --audio
python3 tools/check_r1.py sdk-midi/build-ram/audio/probe.elf
python3 tools/test_usb_capture.py
cc -fsanitize=address,undefined tools/test_usb_queue.c -o sdk-midi/build-ram/audio/test_queue
sdk-midi/build-ram/audio/test_queue
```

- The scratch folder must contain `pi32v2-llvm/bin`, `fw-AD16N/sdk`, `ocarina_sdk_midi/*.o`, and `pi32v2-isa`. Music table generation uses Node.js 24 and the private unpacked HORI 0.77 `fw077_out_400/files/app.bin` or `OCARINA_STOCK_APP`. Keep proprietary files, backups and complete generated images private.
- Add `--live-audio` to the audio build for diagnostic counters and repeatable synth notes. Its output is `sdk-midi/build-ram/live-audio`. For octave split use `--ram --synth --split` and `sdk-midi/build-ram/split`. Read the manifest and linker map for the selected artifact. An ISA scan can leave undecoded instructions and does not establish hardware compatibility.
- For Mac hardware, remove batteries and disconnect USB for five seconds. Hold the mouthpiece **PLAY** while reconnecting, release it, and check `ioreg -p IOUSB -w0` for one `UACDemoV1.0`. Normal firmware should enumerate as `Ocarina USB-MIDI`. A normal cold boot can briefly expose the update identity.
- The signed Mac preview has a **Try** path for its pinned RAM image. For custom audio builds use [the RAM trial guide](firmware/ocarina-usb-midi/guides/usb-audio-trial.md), `tools/mac_audio_trial.py`, `tools/mac_run_probe.py` and `macos/usb_session.py`. The loader claims USB with macOS administrator approval, matches the active console account, writes and reads back RAM, then launches the probe. For a newly reviewed diagnostic image, stage it at the runner's expected path and update the expected SHA-256 in the staged runner. Keep the released pin intact. Stage the runner, imports and verified `isd/uc03loader.bin` outside macOS-protected Documents or Downloads if the privileged process cannot read them. Do not load a flash candidate through the RAM runner.
- After launch check enumeration, actual notes, audio if relevant, and settings replies. Unplugging with batteries removed ends the trial. For approved permanent installs, use the packaged installer and a fresh two-pass backup, let it verify the complete readback, then cold boot without PLAY. If it reports `Reader already running`, the backup helper is still in RAM. Check for a fresh update-mode USB registry instance after a battery-out disconnect before retrying.

## Verified behavior and open issues

- Firmware is Jieli AD16N. MIDI uses EP1 and USB Audio Class 1 capture uses EP3 IN. Audio is 32 kHz, 16-bit mono from the synth before the headphone/speaker volume path. MIDI off suppresses musical notes while keeping the control port. Audio off feeds digital silence to an open host input. The physical volume dial does not set USB level.
- The [0.4.0 prerelease](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.0) defaults to MIDI on and audio off for blank and unmarked legacy storage. Both outputs can be toggled in the Mac or Qt helper. **Save USB** commits the choice without changing the saved sound. It consumes an append-only slot shared with presets. The last recorded physical 0.4.0 check verified audio-on and MIDI-only settings across separate cold boots, with 11 slots remaining. Query the device before assuming that is still its state.
- Extra USB servicing, a larger PCM queue and alternating aligned DMA buffers are in the revised path. The earlier installed image produced mid-take bursts. One corrupt 32-sample packet looked byte-shifted. The revised RAM build passed five minutes of automated synth playback and a separate one-minute live-pad test. The revised installed build had 37.2 seconds of active playing in a clean three-minute capture. Five active minutes on the installed build were never established. Onboard songs currently need a physical PLAY press for each phrase.
- A sustained sine recording with synth vibrato off had steady level and no clipping, but pitch moved from roughly 349 Hz to 355–356 Hz and the spectrum had about 4 Hz-spaced sidebands. Blockwise clock correction is a hypothesis. [Issue #14](https://github.com/antiero/Ocarina-Hero/issues/14) tracks simultaneous USB/headphone PCM comparison and a possible continuous correction prototype. Keep USB audio opt-in.
- The comparative MIDI benchmark returned all 3,000 scripted events. Active audio added about 0.07 ms median round trip versus audio off on the tested Mac. This exercises the scan loop and MIDI transmit path without measuring finger recognition or DAW latency. See `tools/benchmark_usb_midi.py` and the RAM trial guide.
- The Mac 0.4.0 app was installed in `/Applications/Ocarina Hero.app`. The published Mac ZIP is ad hoc signed and unnotarized. The Qt release asset is a source kit. Local Qt tests passed, while the Windows executable and native hardware testing were still pending. Release work was pushed on `release/usb-audio-040`. Check current tags and branch status before updating assets.

## Where to look next

- [USB persistence, installation, hashes and test history](firmware/ocarina-usb-midi/guides/usb-persistence.md)
- [Audio trials, queue tests and MIDI benchmark](firmware/ocarina-usb-midi/guides/usb-audio-trial.md)
- [Mac installer and local packaging](firmware/ocarina-usb-midi/macos/README.md) and [split trial](firmware/ocarina-usb-midi/macos/trial/README.md)
- [Qt source kit and Windows build steps](firmware/ocarina-usb-midi/desktop/USB-PREVIEW.md)
