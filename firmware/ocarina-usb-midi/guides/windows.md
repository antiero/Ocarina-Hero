# Ocarina Hero for Windows

Use the Qt app to back up a **HORI NSX-261**, try Song Mode over USB, install it permanently or restore HORI 0.77. If you just want to play [Ocarina Hero](https://ocarinahero.cc/) with the original gamepad controls, keep the stock firmware.

An earlier Windows x64 build was tested on one instrument in a Windows 11 VM. Rebuild with 0.2.3 for the new controls. The Windows EXE is unsigned. Only run a copy you built yourself or obtained from a trusted source.

## Get the app

**Already have `Ocarina-Hero.exe`?** Put it in a local folder and skip to [Connect the ocarina](#connect-the-ocarina). The packaged app needs no Python installation, separate Jieli kit or device key.

**Building from GitHub?** The Windows source is on `main`. There is no published Windows EXE yet. You can build it entirely on Windows.

1. Install Python 3.12 x64 with the Python launcher. Download and extract the [main branch ZIP](https://github.com/antiero/Ocarina-Hero/archive/refs/heads/main.zip) or clone the repository.
2. Save the [Ocarina MIDI 0.2.3 Mac ZIP](https://github.com/antiero/Ocarina-Hero/releases/download/mac-v0.2.3/Ocarina-MIDI-0.2.3-macOS-arm64.zip) in Downloads. **Keep this ZIP intact.** The build reads four shared resources from it. No Mac is needed.
3. On [HORI’s English firmware page](https://stores.horiusa.com/nsx-261/firmware/), click **Download Firmware**. Save `NSX-261 update_V077.exe` in Downloads. Keep it for the app. You do not need to launch it.
4. Open PowerShell in the extracted repository folder containing `firmware`. Run the commands below one at a time. Stop if any command fails. Adjust the two download paths if necessary.

```powershell
Set-Location .\firmware\ocarina-usb-midi\desktop
$env:HORI_UPDATER = "$HOME\Downloads\NSX-261 update_V077.exe"
$archive = "$HOME\Downloads\Ocarina-MIDI-0.2.3-macOS-arm64.zip"
py -3.12 -m venv build\env
$python = ".\build\env\Scripts\python.exe"
& $python -m pip install -r requirements.txt
& $python prep.py --release $archive
& $python -m unittest -v
& $python pack.py
```

Preparation checks the ZIP, reader and both firmware images. Expect seven passing tests before packaging. The output is **`build\dist\Ocarina-Hero.exe`**. Building and testing do not change the ocarina.

## Connect the ocarina

1. Open **Ocarina-Hero.exe** and approve the administrator prompt for USB access.
2. Click **Choose updater…** and select the official `NSX-261 update_V077.exe` from [HORI](https://stores.horiusa.com/nsx-261/). The app reads it locally without executing it. Wait for **Updater verified**.
3. Remove the batteries and disconnect headphones. Find the [USB-C port](install.md#find-the-port) inside the battery compartment. Use a data cable.
4. **Hold the PLAY button on the mouthpiece** as you plug in USB, then release it. Leave the pads clear. Look for **Update mode**. In UTM, assign **UACDemoV1.0** to Windows. Cancel any prompt to format a disk.

Each time you need update mode again, unplug for two seconds and repeat step 4.

## Back up and try Song Mode

1. Click **Back up**. Keep USB connected while the app compares two full reads. Wait for **Backup verified**. Use **Show backups** to locate the private copy. It contains whatever firmware is currently installed.
2. Leave the app open. Reconnect in update mode and click **Try now**. This runs from RAM until unplugged.
3. Select the **music note**, hold one pad and press PLAY. Release both to let the song finish or press PLAY again to stop. Switch to the **ocarina** for free play. Select **Ocarina USB-MIDI** as your DAW input and play a note. In UTM, the MIDI device may reconnect to the host instead of Windows.

To end the trial, unplug and reconnect without pressing PLAY.

## Install permanently

**A failed write can prevent startup.** Read the [recovery instructions](recovery.md#return-to-hori-firmware) first. Keep the computer on stable power, disable sleep and leave the cable connected during the write.

1. After a successful trial, reconnect in update mode. If you closed the app, select the updater, make a fresh backup and reconnect in update mode again.
2. With a matching 0.77 backup, click **Install…** and confirm **Install Song Mode**. The app compares the device with the backup again before writing.
3. Wait for **Flash verified**. Reconnect normally without holding PLAY and [check both switch positions](recovery.md#check-playback).

## Restore HORI 0.77

Select the same official updater. Connect in update mode, click **Back up** and wait for verification. This time the backup should contain the installed Song Mode firmware. Reconnect in update mode, click **Restore…** and confirm **Restore HORI 0.77**. After **Flash verified**, reconnect without PLAY. Check for **HORI ocarina** and test the original gamepad in Ocarina Hero.

Restore uses the verified 0.77 application from the updater. It does not write a raw backup file.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Updater rejected | Select the original 0.77 EXE. The Mac ZIP is only for building the app. |
| Back up or Try now unavailable | Reconnect holding the mouthpiece button. Check for Update mode and give the VM the USB device if needed. |
| Install or Restore unavailable | Verify the updater and make a fresh backup in this session. Reconnect in update mode. The available action depends on the backup. |
| Unsupported layout | Older [vendor-kit installations](windows-vendor-kit.md) used a different layout. See [official recovery](recovery.md#return-to-hori-firmware). |
| Write error or no verification | Keep USB connected while the app is busy. Record the error, keep your backup and check [recovery](recovery.md) before retrying. |

## Updating from 0.2.1

Back up the installed firmware. If the app offers **Restore HORI 0.77**, restore it first and wait for verification. Reconnect in update mode and make a fresh backup of 0.77 before installing 0.2.3. Keep both backups private. For older vendor-kit installations, follow the [recovery guide](recovery.md).
