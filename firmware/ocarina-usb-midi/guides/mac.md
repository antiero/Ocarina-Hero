# Back up and try Song Mode on a Mac

[Installation overview](install.md) · [First play and recovery](recovery.md)

This guide uses an Apple silicon Mac. The backup helper reads the installed flash twice. The temporary player runs in RAM. Neither command programs flash. You can finish here and keep your current firmware.

## What you need

- Python 3.12, Homebrew and administrator access. The USB tools look for libusb under `/opt/homebrew/lib`.
- For a backup, the matching vendor file `uc03loader.bin`. The helper checks its size and payload hash before connecting.
- For playback, either **a trusted RAM build** with both `probe.bin` and `manifest.json`, or **the complete build environment** below. A flash image has the same filename but a different start address.

For the version covered here, download the [tested source ZIP](https://github.com/antiero/Ocarina-Hero/archive/1094be9ad52eaaff127e319a2346cb5749b7e067.zip) and unzip it, or use a checkout of that commit. The ZIP contains source code only. Keep these guides open while you work.

Open Terminal in the extracted folder that contains `package.json`. Run the rest of this page in the same window.

```sh
cd firmware/ocarina-usb-midi
brew install libusb
python3.12 -m venv .venv
.venv/bin/python -m pip install pyusb
```

### If you already have a RAM build

Put both files together in `sdk-midi/build-ram/`. The manifest must say `"mode": "ram"`. Verify the source of the pair independently. The loader checks that the image matches the manifest, which cannot prove who made it. Skip the build commands.

### If you are building from source

Install Node.js 24 and the Mac command line developer tools. Check the [toolchain list](../README.md#toolchain-setup). The default location is `toolchain/` inside the current directory. If you store it elsewhere, set `OCARINA_SCRATCH` to that folder. Set `OCARINA_STOCK_APP` to the unpacked HORI 0.77 `app.bin` if you use a different path. The build checks the stock application hash before generating music tables.

```sh
.venv/bin/python sdk-midi/build.py --ram
.venv/bin/python tools/check_r1.py sdk-midi/build-ram/probe.elf
cc -Isdk-midi -Isdk-midi/build-ram tools/test_song_player.c -o sdk-midi/build-ram/test_player
sdk-midi/build-ram/test_player
```

Look for `known_incompatible` equal to `[]` and `12 song sequences passed`. The instruction scan can leave undecoded instructions. It cannot guarantee that a build will run on the device.

## 1. Save the installed firmware

Create the folder with `mkdir -p isd`. Place the helper at `isd/uc03loader.bin` inside the current directory. Disconnect other UC03 devices. Close apps using the ocarina. If Windows is running in a VM, keep the USB device attached to macOS.

Prepare the command below. Unplug the ocarina, hold the **PLAY button on the mouthpiece**, connect USB, then release PLAY. Run the command promptly. Enter your Mac password only in Terminal if prompted.

```sh
sudo "$PWD/.venv/bin/python" tools/mac_load_helper.py --load-helper --backup-flash
```

Wait for the command to finish before unplugging. Check for both of these messages.

```text
Flash ID: 856013
Backup status: VERIFIED_TWO_PASS_BACKUP
```

The `captures/` directory holds two 524,288-byte files and a JSON manifest. The filenames retain `UNVERIFIED` even after a successful comparison. Use the status in the manifest. Keep the files together and copy them somewhere private outside the checkout.

**Stop before permanent installation** if the ID differs, either pass fails or the manifest reports a mismatch. The backup contains whatever was installed when you ran the command. It is a raw dump with no automatic restore tool in this project.

## 2. Run the temporary player

After the backup exits, unplug and re-enter update mode with PLAY. This clears the backup helper from RAM. Keep fingers off the pads and run the following command promptly.

```sh
sudo "$PWD/.venv/bin/python" tools/mac_run_probe.py --run
```

The loader checks the image, uploads it, reads it back and waits for the USB device to change. The original connection may report a disconnect. Look for **SUCCESS** and **Ocarina USB-MIDI** before trying the [two playback checks](recovery.md#check-playback).

Unplug and reconnect without holding PLAY to return to the installed firmware. If you want to keep the new version, continue to [permanent installation](windows.md).
