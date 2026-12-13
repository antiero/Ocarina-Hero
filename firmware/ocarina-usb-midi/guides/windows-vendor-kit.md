# Legacy Windows vendor kit

For the current app, use the [Windows Qt guide](windows.md). The steps below apply only to the older Jieli writer and require a matching private kit and device key.

[Installation overview](install.md) · [Mac backup and temporary test](mac.md) · [Recovery](recovery.md)

This changes flash memory. Use the NSX-261 only. The tested setup used Windows in UTM on a Mac. Keep the computer on stable power, disable sleep for the write and avoid moving the cable.

**Before continuing**, check that the backup reported `VERIFIED_TWO_PASS_BACKUP` and flash ID `856013`. Test the matching RAM version first. Have the [HORI recovery instructions](recovery.md#return-to-hori-firmware) available on Windows. If any of these steps failed, stop here.

## Prepare the files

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

**Do not use the 0.2.3 export with this guide.** For the new switch layout and PLAY controls, use the [Qt app](windows.md).

The commands below are pinned to the tested **9,528-byte** Song Mode image from [commit 1094be9](https://github.com/antiero/Ocarina-Hero/commit/1094be9ad52eaaff127e319a2346cb5749b7e067). A different hash means a different build. Stop and check the files instead of substituting a new hash just to pass the check.

Create a private folder on Windows. Copy the flash application into it as `song-mode.bin`, plus [flash-from-share.ps1](../tools/flash-from-share.ps1) from the repository. Put your matching vendor kit in the `isd` subfolder. The script uses the following layout.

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

If completion is missing, keep the output and any `flash-*.log` under `C:\OcarinaWork\isd`. [Check the failure stage](recovery.md#troubleshooting) before any retry.
