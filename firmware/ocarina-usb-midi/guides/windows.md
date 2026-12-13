# Install custom MIDI firmware on Windows

[Installation overview](install.md) · [Mac backup and temporary test](../macos/README.md#try-it) · [Recovery](recovery.md)

**There is no standalone Windows installer yet.** This guide is for NSX-261 owners who already have the matching Jieli UC03 vendor kit and device key. Neither the GitHub download nor HORI’s official updater supplies a ready-to-use custom Windows kit. If you only have a Windows PC and the public downloads, you can still [play Ocarina Hero with the original firmware](../../../README.md#connecting-the-ocarina).

The tested setup used Windows in UTM on a Mac. A Windows-only backup and temporary test have not been validated. If you have a compatible Mac, the [Mac app](../macos/README.md) can perform the entire installation directly.

## Before you start

- Check the model is **NSX-261**. Remove the batteries and use a USB-C data cable. [Find the port](install.md#find-the-port).
- Keep a private backup of this instrument. The Mac app must show **Backup verified**. For the Terminal workflow, check for `VERIFIED_TWO_PASS_BACKUP` and flash ID `856013`. Test the temporary version before writing.
- Read [HORI recovery](recovery.md#return-to-hori-firmware) first. Windows installations use a different layout and require the official Windows updater to restore 0.77. A failed write can prevent startup. Keep the computer on power and disable sleep during the write.

## Prepare the files

### Export the application from Ocarina MIDI

1. On an Apple silicon Mac running macOS 14 or later, open [Ocarina MIDI 0.2.1](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.2.1).
2. Click **Choose updater…** and select `NSX-261 update_V077.exe` from [HORI](https://stores.horiusa.com/nsx-261/firmware/). The app reads it locally without running it.
3. Once verified, open **More options (…) → Export Windows install image…**. Save `song-mode.bin` and transfer it to Windows. This is the application only. You still need the vendor files below.

If you already have the matching permanent application from a trusted builder, go to [Set up the Windows folder](#set-up-the-windows-folder). Verify its hash before use.

### Alternative for developers

If building from source, continue in the Mac Terminal directory from the [Mac guide](mac.md). Build again **without** `--ram`.

```sh
.venv/bin/python sdk-midi/build.py
.venv/bin/python tools/check_r1.py sdk-midi/build/probe.elf
shasum -a 256 sdk-midi/build/probe.bin
```

Check that `known_incompatible` is empty and that `sdk-midi/build/manifest.json` says `flash-candidate`. Keep the SHA-256 result to compare after transfer. If using a build supplied to you, verify its hash against the trusted builder’s record.

| File | Purpose |
| --- | --- |
| `sdk-midi/build/probe.bin` | Permanent application, entry `0x04000100` |
| `sdk-midi/build-ram/probe.bin` | Temporary test only. Never flash this file. |
| Raw backup, stock `app.bin` or a vendor `.fw` | Keep separate from the custom application. |

## Set up the Windows folder

The commands below are pinned to the tested **9,528-byte** Song Mode image from [commit 1094be9](https://github.com/antiero/Ocarina-Hero/commit/1094be9ad52eaaff127e319a2346cb5749b7e067). A different hash means a different build. Stop and check the files instead of substituting a new hash just to pass the check.

Create a private folder on Windows. Copy the flash application into it as `song-mode.bin`, plus [flash-from-share.ps1](../tools/flash-from-share.ps1) from the repository. On GitHub, use **Download raw file** for the script. In File Explorer, enable file name extensions and check that the script ends in `.ps1`. Put your matching vendor kit in the `isd` subfolder. The script uses the following layout.

```text
C:\OcarinaSource\
    flash-from-share.ps1
    song-mode.bin
    isd\
        isd_download.exe
        uc03loader.bin
        usbboot.bin
        uboot.boot
        ota.bin
        dir_eq
        chipkey.key
        isd_config.ini
```

Use the complete kit from the same device profile. The script verifies the application hash but cannot establish the origin or compatibility of the vendor files. Keep the source directory separate from the working copy at `C:\OcarinaWork`.

## Check the application in Windows PowerShell

Run this first with the ocarina disconnected. It checks the files without starting the installer.

```powershell
$ErrorActionPreference = 'Stop'
Set-Location C:\OcarinaSource
$expected = 'e7d8539aa2c1db6fff170c0b82c72c493318327969db2bf79ebf949444122e52'
$files = 'isd_download.exe','uc03loader.bin','usbboot.bin','uboot.boot','ota.bin','dir_eq','chipkey.key','isd_config.ini'
foreach ($path in '.\flash-from-share.ps1','.\song-mode.bin') {
    if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing $path" }
}
if ((Get-Item -LiteralPath '.\song-mode.bin').Length -ne 9528) { throw 'Wrong image size' }
foreach ($file in $files) {
    if (!(Test-Path -LiteralPath ".\isd\$file" -PathType Leaf)) { throw "Missing $file" }
}
if ((Get-FileHash .\song-mode.bin -Algorithm SHA256).Hash -ne $expected) { throw 'Wrong firmware image' }
```

If PowerShell shows an error, resolve it before connecting. Review the script before running it. It copies the kit to the local working directory, checks the copied application and calls the vendor writer.

## Write the firmware

1. Keep the same PowerShell window open. Disconnect other update devices and close any HORI updater or Mac USB tools.
2. Hold the **PLAY button on the mouthpiece**, connect USB and release PLAY. In UTM, attach **UACDemoV1.0** to Windows. If Windows asks to format a disk, cancel.
3. Run the following command promptly while the device is still in update mode. **It starts the write immediately.**

```powershell
.\flash-from-share.ps1 -Image .\song-mode.bin -ExpectedSha256 $expected -Share C:\OcarinaSource -Local C:\OcarinaWork
```

4. Leave USB connected until the command exits. The script may display the vendor output only after the writer finishes. Look for `Online flash id: 856013` and **`Download completed.`** with no script error. A copied file or a progress line alone does not confirm success.
5. After confirmed completion, unplug and reconnect **without PLAY**. In UTM, return the MIDI device to the Mac if that is where you play. [Check playback](recovery.md#check-playback).

After reconnecting, select **Ocarina USB-MIDI** in your MIDI application. In **Auto**, tap a pad to check note input. In **Free**, tap and release a pad to hear a song. Press the mouthpiece button to stop it.

If completion is missing, keep the output and any `flash-*.log` under `C:\OcarinaWork\isd`. [Check the failure stage](recovery.md#troubleshooting) before any retry.
