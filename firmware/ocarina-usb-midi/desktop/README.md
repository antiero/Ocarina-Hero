# Ocarina Hero for Windows and Linux

**Latest: [Ocarina Hero 0.4.5 Qt source kit](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.5) with the 0.4.4 Patch Selector firmware.** Build it with the [local preview instructions](USB-PREVIEW.md). It supports experimental USB audio. MIDI starts enabled. Open **USB**, enable **USB Audio**, then choose **Save USB** to keep the setting on the Ocarina. Select **Ocarina USB-MIDI** as a 32 kHz mono recording input. The speaker and headphones remain independent. Install the current firmware to get these defaults. [Settings and limitations](../guides/usb-persistence.md)

Experimental PySide6 utility for the HORI Electric Ocarina of Time NSX-261. The Windows build uses the Windows disk driver. The Linux build uses libusb. The legacy 0.2.3 profile writes three application sectors. The opt-in USB preview shares the five-sector layout and pinned firmware with the Mac USB preview.

**USB audio is experimental and disabled by default.** See [local preview instructions](USB-PREVIEW.md). The remaining instructions below cover the legacy build.

## Compatibility

The new controls were tested on a Mac. The previous x64 executable was built and tested in a Windows 11 VM on Apple silicon with USB passthrough. The stock backup matched the Mac capture byte for byte. Temporary playback, permanent installation and playback after a normal reconnect worked on one NSX-261. The resulting full flash backup matched the Mac-installed Song Mode image byte for byte. The Windows app restored HORI 0.77 and the instrument reconnected as a USB HID gamepad. In UTM the MIDI interface can reconnect to macOS. Native Windows MIDI detection and hardware access on Linux still need separate verification.

## Use the preview

For a Windows walkthrough, see [Build, install and restore on Windows](../guides/windows.md).

1. **Windows 11** — Copy the portable `Ocarina-Hero.exe` to a local folder. It asks for administrator access to talk to the USB storage driver. This development build is unsigned. Only run a trusted copy. No separate Python installation or vendor flashing kit is needed for the packaged app.
2. **Linux** — Extract the archive matching your CPU, keep the folder together and run `./Ocarina-Hero/Ocarina-Hero`. Use a desktop session with libusb 1.0 and USB device permissions. USB operations on Linux have not been tested on hardware. Avoid permanent changes on Linux at this stage.
3. Get [HORI’s original NSX-261 update_V077.exe](https://stores.horiusa.com/nsx-261/firmware/). Use **Download Firmware** on the English page and save the EXE from Google Drive. Click **Choose updater** and select the file. The app checks its SHA-256 locally and reads the necessary tables without executing the updater.
4. Remove the batteries and disconnect headphones. Hold the physical **PLAY button on the mouthpiece** while plugging in a USB data cable, then release it. Cancel any request to format or initialise a disk. In a VM, give **UACDemoV1.0** to the guest.
5. Choose **Back up**. Two complete reads must match. Use **Show backups** and keep the file private. A backup captures the current firmware and is not a recovery installer.
6. Unplug for two seconds. Reconnect holding PLAY, then release it. **Try now** runs in RAM until unplugged. With the music note selected, hold one pad and press PLAY to start a song. Select the ocarina for free play and check MIDI input. If a VM loses the device after launch, look for **Ocarina USB-MIDI** on the host.

## Permanent changes

Only proceed with a verified backup, a successful trial and a [recovery plan](../guides/recovery.md#return-to-hori-firmware). A failed write can prevent startup. Use stable power and keep the computer awake.

Back up in this session, then reconnect in update mode. For a compatible 0.77 backup the app offers **Install**. For a matching custom installation it offers **Restore**. A previous installation made with the Windows vendor kit uses a different layout. Use the official Windows updater to restore that layout first.

Confirm the operation and leave USB connected until flash verification completes. The app checks two fresh reads against the saved backup, writes three application sectors and verifies the whole device. Reconnect without PLAY and check normal startup. If an error occurs, retain the backup and error message and avoid blind retries.

## Build from source

Use Python 3.12 on the target OS. Clone the repository and run the commands below from `firmware/ocarina-usb-midi/desktop`. Keep the sibling `tools` and `macos` directories in place. Save these two files in Downloads.

- [Ocarina MIDI 0.2.3 ZIP](https://github.com/antiero/Ocarina-Hero/releases/download/mac-v0.2.3/Ocarina-MIDI-0.2.3-macOS-arm64.zip) — keep it zipped. The preparation script checks the archive SHA-256 and extracts only two firmware templates, the UC03 reader and its licence. No Mac is required.
- [HORI 0.77](https://stores.horiusa.com/nsx-261/firmware/) — click **Download Firmware** and save `NSX-261 update_V077.exe`. The script reads this file locally to check both reconstructed images.

Neither download is executed. This builds the desktop application using existing firmware resources. Recompiling the device firmware itself requires the [firmware toolchain](../guides/mac.md#what-you-need). Stop if any step fails.

### Windows build

Follow the [Windows PowerShell build steps](../guides/windows.md#get-the-app) from the repository root. The output is `build\dist\Ocarina-Hero.exe` under the desktop directory.

### Linux build

Build on the target CPU architecture. The x86-64 and ARM64 packages were tested on Debian 13 under X11 in containers. Install the [Qt runtime dependencies](Dockerfile), including libusb 1.0. For a headless build set `QT_QPA_PLATFORM=offscreen` for tests only.

```sh
export HORI_UPDATER="$HOME/Downloads/NSX-261 update_V077.exe"
archive="$HOME/Downloads/Ocarina-MIDI-0.2.3-macOS-arm64.zip"
python3.12 -m venv build/env
. build/env/bin/activate
python -m pip install -r requirements.txt
python prep.py --release "$archive"
python -m unittest -v
python pack.py
build/dist/Ocarina-Hero/Ocarina-Hero --self-test "$HORI_UPDATER"
```

Keep the entire `build/dist/Ocarina-Hero/` directory together. Run its `Ocarina-Hero` executable without arguments to open the app.

### Verification and local resources

On either platform, `--self-test` followed by the quoted HORI updater path checks the images, enumerates devices and saves `preview.png` in the working directory. It does not upload or write firmware.

Maintainers can omit `--release` and point `OCARINA_RESOURCES` at a local resource directory (default `../macos/build/resources`) or an extracted Linux preview’s `_internal` folder. It must contain `ram.template`, `flash.template`, `Jieli-LICENSE.txt` and `uc03loader.bin` (also accepted under `isd/`). Keep backups, keys and the original updater out of source control.
