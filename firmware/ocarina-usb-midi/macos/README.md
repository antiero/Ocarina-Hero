# Ocarina Hero for Mac

**Latest: [Ocarina Hero 0.4.5](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.5) with the 0.4.4 Patch Selector firmware.**

**0.4.4 Patch Selector preview.** Choose **Patch Selector** under **Synth → Thumb pads** to cycle through the six factory sounds in Zelda Free Play. [Patch Selector controls](../guides/synth.md#patch-selector)

## Synth controls

The [0.4.5 Mac preview](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.5) adds the rotary layout and a resizable Synth window. It uses the same firmware as 0.4.4.

Drag a knob up or right to increase its value, or use the arrow keys when it has focus. The waveform graph shrinks as you resize the window so the patches, knobs and save actions stay visible.

| Default window | Compact window |
| --- | --- |
| ![Mac synth at its default size](../../../docs/screenshots/synth-mac.jpg) | ![Mac synth at its minimum size with all controls visible](../../../docs/screenshots/synth-compact.jpg) |

## Firmware previews

**0.4.3 Startup Chime preview.** The Ocarina plays a short chime at startup through its speaker, using the physical volume control.

**Thumb pads.** Choose Pitch Shift, Extra L/R, Octave Shift or Disabled under **Synth → Thumb pads** for Zelda Free Play. **Save to Ocarina** stores the mode for startup. [Thumb pad controls](../guides/synth.md#thumb-pads)

**0.4.1 Octave Split preview.** The [Mac release](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.1) starts in Octave Split. In Zelda Free Play, the five left-hand note pads play an octave lower on USB MIDI, the speaker and headphones. Turn off **Octave Split** in **Synth** and choose **Save to Ocarina** to start in mirrored mode.

**0.4.0 USB Synth preview.** The [Mac app and Windows Qt source kit](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.0) support experimental USB audio. MIDI starts enabled. Open **USB**, enable **USB Audio**, then choose **Save USB** to keep the setting on the Ocarina. Select **Ocarina USB-MIDI** as a 32 kHz mono recording input. The speaker and headphones remain independent. Install the current firmware to get these defaults. [Settings and limitations](../guides/usb-persistence.md)

Experimental preview for Apple silicon Macs running macOS 14 or later and the HORI NSX-261. You can back up the instrument and try the [synth engine](../guides/synth.md) over USB. **Try USB Synth** lasts until unplugged. **Install USB Synth Preview** and **Restore HORI 0.77** change flash memory permanently.

[Download Ocarina Hero 0.4.5 for Mac](https://github.com/antiero/Ocarina-Hero/releases/download/mac-v0.4.5/Ocarina-Hero-0.4.5-preview-macOS-arm64.zip) · [Synth controls and presets](../guides/synth.md)

**Upgrading from an earlier Ocarina Hero?** Quit the old app and open Ocarina Hero 0.4.5. If the 0.4.4 Patch Selector firmware is already installed, skip the firmware steps. This update only changes the app. Otherwise, **Install USB Synth Preview** upgrades HORI 0.77, Song Mode 0.2.3, Synth 0.3.0 and earlier USB Synth previews. Your DAW still sees **Ocarina USB-MIDI**. The 0.4.5 preview is ad hoc signed and unnotarized.

After reconnecting, the app reads the instrument again. Save a local preset before unplugging to keep live edits. Device saving requires an existing compatible preset record and is unavailable on fresh installations.

## Try it

1. Open **Ocarina Hero → Firmware**. The packaged app includes its USB tools. You don't need Terminal, Python, Homebrew or Windows to try it.
2. Download the [official HORI 0.77 updater](https://stores.horiusa.com/nsx-261/firmware/). Use **Choose updater** to select `NSX-261 update_V077.exe`. The app checks the file locally and reads the pad map and audio filter without running the EXE. Choose it again each time you launch the app.
3. Remove the batteries, disconnect headphones and use a USB-C data cable. Switch power on. Hold the **PLAY button on the mouthpiece** while connecting, release it and keep the pads clear. Keep the USB device on the Mac if a VM asks.
4. Choose **Back up**. Allow USB access and approve the macOS administrator prompt. Keep the cable connected until the two reads match. Use **Show in Finder** to locate the private backup in `~/Library/Application Support/Ocarina MIDI/Backups`. It contains whatever is installed now.
5. Unplug for two seconds and repeat step 3. Choose **Try USB Synth** and approve the prompt. Select the **ocarina** for free play or the **music note** for songs. Hold one pad and press PLAY, then release both. Other pads won’t interrupt the song. Press PLAY again to stop.

If update mode times out, unplug and repeat step 3. If the app rejects the updater, check the model and version. Renaming a different file won't work.

**Export legacy 0.2.3 image** exports the verified application as `song-mode.bin`, equivalent to the flash build's `probe.bin`. It is not a complete update package. The [legacy Windows writer guide](../guides/windows-vendor-kit.md) requires an older image. Do not use the 0.2.3 export with that guide. The [Windows Qt app](../guides/windows.md) reads the original HORI updater directly. Keep backups and generated files private.

## Experimental permanent installation and restore

On one NSX-261, the five-sector upgrade from 0.2.3 to Synth 0.3.0 passed full flash readback. After a normal USB power cycle the instrument returned as USB MIDI and reported all twelve saved Glass Bell settings over SysEx. The 0.3.0 restore path has passed simulated USB tests only.

**Earlier Song Mode tests.** On one NSX-261, the Mac app installed Song Mode over official 0.77, verified the full flash, and booted with working MIDI and speaker playback. After the Mac restore, the same instrument reconnected as HORI ocarina with a USB HID interface. Other devices and interrupted-write recovery remain untested. Keep the [Windows recovery procedure](../guides/recovery.md) available. A failed write can leave the instrument unable to start. This preview supports only the verified NSX-261 0.77 layout and its matching Mac installation. Older Windows vendor-kit installations have a different partition map. Use HORI’s Windows updater to return those to 0.77 first.

1. Follow steps 1–4 above. The app also recognises the latest backup on launch if it is less than 30 minutes old. The backup must match the current device exactly.
2. Reconnect holding PLAY, release it and choose **Install USB Synth Preview** for a stock, Song Mode 0.2.3, Synth 0.3.0 or earlier preview device or **Restore HORI 0.77** for a Mac installation. Check the confirmation carefully.
3. Keep the Mac awake, plugged into power and connected directly to the ocarina. Approve the administrator prompt. Do not quit, unplug or close the lid during the operation.
4. Wait for flash verification. Reconnect normally without PLAY. Check MIDI and speaker playback after installation, or the original HORI gamepad after restore. If a write fails, keep the backup and follow the recovery guide. Do not retry blindly.

Restore reinstates the 0.77 application from the official updater and retains the device’s settings. It is not a factory reset or a general backup writer. The app compares two fresh reads against the saved backup, writes five 4 KiB application sectors with the directory last, then compares all 512 KiB. Neither operation writes the boot sectors, settings or calibration areas.

## Build the preview

Start with both [firmware builds](../guides/mac.md) in `../sdk-midi/build-ram` and `../sdk-midi/build`. Keep these 0.2.3 builds for legacy export and compatibility tests. The hashes in `release.py` and `synth_layout.py` must match. Use Xcode, XcodeGen, Homebrew libusb and framework Python 3.12 with PyInstaller 6.12 and PyUSB 1.2.1. From this directory run

```sh
python3.12 -m pip install --target build/deps setuptools==80.10.2
export OCARINA_SCRATCH="/path/to/directory-containing-fw-AD16N"
export HORI_UPDATER="$HOME/Downloads/NSX-261 update_V077.exe"
python3 ../sdk-midi/build.py --ram --synth
python3 ../sdk-midi/build.py --synth
./build-preview.sh
```

Tested SDK revision was `86e63460d9254c6a07bc3782d48f48b54d9ef76f`. The script removes both HORI tables from the templates, bundles the SDK reader and checks the extracted ZIP, including libusb loading and image reconstruction. These tests do not access an instrument.

## Direct distribution

The default build uses an ad hoc signature for local testing. For a Developer ID build, set `OCARINA_SIGN_ID` to a Developer ID Application identity and run `./build-preview.sh`. The helper, embedded libraries and app must use the same team. Set `NOTARY_PROFILE` to a notarytool Keychain profile, then run `./notarize.sh` to upload the signed preview to Apple. It staples the ticket, checks Gatekeeper and runs the tests against the extracted release ZIP. Publish only the versioned ZIP, never the intermediate preview archive.

For the current USB Synth preview, build and notarize from this directory.

```sh
./build-usb-preview.sh
OCARINA_PERSISTENT_USB=1 ./notarize.sh build/Ocarina-Hero-0.4.5-preview-macOS-arm64.zip
```


Review redistribution rights for the SDK components and song content, the privileged helper and signed hardware operation before public distribution. The Mac app is independent of HORI and Nintendo.

## Updating from 0.2.1

Use the [previous 0.2.3 installer](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.2.3) to back up the installed firmware. If that app offers **Restore HORI 0.77**, restore it first and wait for verification. Reconnect in update mode and make a fresh backup of 0.77 before installing 0.2.3. Keep both backups private. For older vendor-kit installations, follow the [recovery guide](../guides/recovery.md).
