# Ocarina MIDI for Mac

Local preview for Apple silicon Macs running macOS 14 or later and the HORI NSX-261. You can back up the instrument and try Song Mode over USB. **Unplugging restores the previously installed firmware.** This preview has no flash writer or restore button.

## Try it

1. Open **Ocarina MIDI**. The packaged app includes its USB tools. You don't need Terminal, Python, Homebrew or Windows to try it.
2. Download the [official HORI 0.77 updater](https://hori.jp/topics-/update/nsx-261/). Use **Choose updater** to select `NSX-261 update_V077.exe`. The app checks the file locally and reads the pad map and audio filter without running the EXE. Choose it again each time you launch the app.
3. Remove the batteries, disconnect headphones and use a USB-C data cable. Switch power on. Hold **PLAY** while connecting, release it and keep the pads clear. Keep the USB device on the Mac if a VM asks.
4. Choose **Back up**. Allow USB access and approve the macOS administrator prompt. Keep the cable connected until the two reads match. Use **Show in Finder** to locate the private backup in `~/Library/Application Support/Ocarina MIDI/Backups`. It contains whatever is installed now.
5. Unplug for two seconds and repeat step 3. Choose **Try Song Mode** and approve the prompt. In **Free**, tap a pad to play a song. In **Auto**, play Zelda 5 over MIDI.

If update mode times out, unplug and repeat step 3. If the app rejects the updater, check the model and version. Renaming a different file won't work.

**Save Windows install image** exports the verified application as `song-mode.bin`, equivalent to the flash build's `probe.bin`. It is not a complete update package. [Permanent installation](../guides/windows.md) still needs the separate Windows kit. Keep backups and generated files private.

## Build the preview

Start with both [firmware builds](../guides/mac.md) in `../sdk-midi/build-ram` and `../sdk-midi/build`. The release hashes in `release.py` must match. Use Xcode, XcodeGen, Homebrew libusb and framework Python 3.12 with PyInstaller 6.12 and PyUSB 1.2.1. From this directory run

```sh
python3.12 -m pip install --target build/deps setuptools==80.10.2
export OCARINA_SCRATCH="/path/to/directory-containing-fw-AD16N"
export HORI_UPDATER="$HOME/Downloads/NSX-261 update_V077.exe"
./build-preview.sh
```

Tested SDK revision was `86e63460d9254c6a07bc3782d48f48b54d9ef76f`. The script removes both HORI tables from the templates, bundles the SDK reader and checks the extracted ZIP, including libusb loading and image reconstruction. These tests do not access an instrument.

The ad hoc signed ZIP in `build/` is for local testing. Before distribution, review redistribution rights for the SDK components and song content, review the privileged helper, validate USB operations on hardware, sign with Developer ID and notarize. A permanent Mac install also needs a validated write and recovery workflow.
