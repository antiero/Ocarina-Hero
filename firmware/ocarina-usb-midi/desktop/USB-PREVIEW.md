# Ocarina Hero 0.4.3 · local Qt preview

**USB audio is experimental and off by default.** Sustained tones can flutter. See [issue #14](https://github.com/antiero/Ocarina-Hero/issues/14). This package contains
source and verified firmware templates, not a Windows executable.
No original updater, private backup, key or complete firmware is included.
The firmware plays a speaker chime at startup using the Ocarina’s physical volume control.

The USB profile uses the same RAM trial and five-sector permanent
firmware as the Mac preview. It recognises HORI 0.77, Song Mode 0.2.3,
Synth 0.3.0 and the current preview. A current preview backup enables
restore to HORI 0.77. The earlier supported builds enable upgrade.
The old three-sector installer cannot restore this preview.

When USB MIDI is connected, open **USB**. MIDI starts on and USB audio starts off with blank storage or an unmarked legacy record. **Save USB** saves both switches
together without changing the startup sound. It shares 16 append-only
slots with saved sounds. RAM mode cannot save. Close the dialog to
release the MIDI ports for a DAW. Qt includes output controls and the
installer, without the Mac sound editor.

## Local Windows build

Use Windows x64 Python 3.12. From the extracted desktop directory
run in PowerShell, replacing the updater path with the original HORI file.

```powershell
$env:OCARINA_PERSISTENT_USB = "1"
$env:HORI_UPDATER = "$HOME\Downloads\NSX-261 update_V077.exe"
$env:OCARINA_RESOURCES = (Resolve-Path ..\resources).Path
py -3.12 -m venv build\env
$py = ".\build\env\Scripts\python.exe"
& $py -m pip install -r requirements.txt
& $py prep.py
$env:QT_QPA_PLATFORM = "offscreen"
& $py -m unittest discover -v
Remove-Item Env:QT_QPA_PLATFORM
& $py pack.py
```

In a maintainer checkout omit OCARINA_RESOURCES and use the Mac
build's usb-resources folder. Set OCARINA_PERSISTENT_USB=1
throughout preparation, tests and packaging. Historical upgrade tests
use private local builds and skip in this source kit. Run the packaged
self-test with the updater path and test on a Windows host before release.
