# Ocarina MIDI for Windows and Linux

Experimental PySide6 utility for the HORI Electric Ocarina of Time NSX-261. The Windows build uses the Windows disk driver. The Linux build uses libusb. Both use the same pinned firmware images, backup checks and three-sector plan as the [native Mac app](../macos/README.md).

## Compatibility

The x64 executable was built and tested in a Windows 11 VM on Apple silicon with USB passthrough. The stock backup matched the Mac capture byte for byte. Temporary playback, permanent installation and playback after a normal reconnect worked on one NSX-261. The resulting full flash backup matched the Mac-installed Song Mode image byte for byte. The Windows app restored HORI 0.77 and the instrument reconnected as a USB HID gamepad. In UTM the MIDI interface can reconnect to macOS. Native Windows MIDI detection and hardware access on Linux still need separate verification.

## Use the preview

1. **Windows 11** — Copy the portable `Ocarina-MIDI.exe` to a local folder. It asks for administrator access to talk to the USB storage driver. This development build is unsigned. Only run a trusted copy. No separate Python installation or vendor flashing kit is needed for the packaged app.
2. **Linux** — Extract the archive matching your CPU, keep the folder together and run `./Ocarina-MIDI/Ocarina-MIDI`. Use a desktop session with libusb 1.0 and USB device permissions. USB operations on Linux have not been tested on hardware. Avoid permanent changes on Linux at this stage.
3. Get [HORI’s original NSX-261 update_V077.exe](https://stores.horiusa.com/nsx-261/firmware/). Use **Download Firmware** on the English page and save the EXE from Google Drive. Click **Choose updater** and select the file. The app checks its SHA-256 locally and reads the necessary tables without executing the updater.
4. Remove the batteries and disconnect headphones. Hold the physical **PLAY button on the mouthpiece** while plugging in a USB data cable, then release it. Cancel any request to format or initialise a disk. In a VM, give **UACDemoV1.0** to the guest.
5. Choose **Back up**. Two complete reads must match. Use **Show backups** and keep the file private. A backup captures the current firmware and is not a recovery installer.
6. Unplug for two seconds. Reconnect holding PLAY, then release it. **Try now** runs in RAM until unplugged. In Free, tap a pad to play a song. In Auto, check MIDI input. If a VM loses the device after launch, look for **Ocarina USB-MIDI** on the host.

## Permanent changes

Only proceed with a verified backup, a successful trial and a [recovery plan](../guides/recovery.md#return-to-hori-firmware). A failed write can prevent startup. Use stable power and keep the computer awake.

Back up in this session, then reconnect in update mode. For a compatible 0.77 backup the app offers **Install**. For a matching custom installation it offers **Restore**. A previous installation made with the Windows vendor kit uses a different layout. Use the official Windows updater to restore that layout first.

Confirm the operation and leave USB connected until flash verification completes. The app checks two fresh reads against the saved backup, writes three application sectors and verifies the whole device. Reconnect without PLAY and check normal startup. If an error occurs, retain the backup and error message and avoid blind retries.

## Build from source

Use Python 3.12 with a virtual environment on the target OS. Install dependencies with `python -m pip install -r requirements.txt`. From this directory set the following environment variables.

- `HORI_UPDATER` points to the original 0.77 EXE.
- `OCARINA_RESOURCES` points to the [maintainer build](../macos/README.md#build-the-preview) resource directory, defaulting to `../macos/build/resources`. It contains `ram.template`, `flash.template`, `Jieli-LICENSE.txt` and `uc03loader.bin`. No personal backups or device keys belong here.

The repository alone does not supply those binaries. When working from an extracted Linux preview, use its `_internal` directory as the resource source. The reader is inside `isd` in that case.

```sh
python prep.py
python -m unittest -v
python app.py
python pack.py
```

On Windows the output is `build/dist/Ocarina-MIDI.exe`. On Linux it is `build/dist/Ocarina-MIDI/`. The optional Dockerfile sets up a headless Linux build environment. For an offline smoke check, run the executable with `--self-test` followed by the quoted updater path in a writable working directory. It verifies both firmware builds, enumerates devices and renders `preview.png` without uploading or writing firmware.

### Linux build example

Run these commands in the desktop directory. Replace both paths with local copies. The Linux packages were built on Debian 13 with Python 3.12. For a desktop build install the Qt platform dependencies listed in the Dockerfile, including libusb, before running the app.

```sh
export HORI_UPDATER="$HOME/Downloads/NSX-261 update_V077.exe"
export OCARINA_RESOURCES="$HOME/Downloads/Ocarina-MIDI/_internal"
python3.12 -m venv build/env
. build/env/bin/activate
python -m pip install -r requirements.txt
python prep.py
python -m unittest -v
python pack.py
build/dist/Ocarina-MIDI/Ocarina-MIDI --self-test "$HORI_UPDATER"
```

The self-test reads the updater and saves a window preview. It does not test physical USB access. The Linux archives were tested under X11 in containers. Use the build that matches your CPU, x86-64 or ARM64.

### Windows build example

From this directory in PowerShell, with Python 3.12 x64 installed and the maintainer resources available, run

```powershell
$env:HORI_UPDATER = "$HOME\Downloads\NSX-261 update_V077.exe"
$env:OCARINA_RESOURCES = "C:\OcarinaResources"
py -3.12 -m venv build\env
$python = ".\build\env\Scripts\python.exe"
& $python -m pip install -r requirements.txt
& $python prep.py
& $python -m unittest -v
& $python pack.py
```

The packaged EXE requires elevation for disk class access. Build in a private workspace and avoid shared writable installation directories. Never upload private backups, chip keys or the original updater with the application.
