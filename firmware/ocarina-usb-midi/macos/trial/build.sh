#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="/Library/Frameworks/Python.framework/Versions/3.12/bin:/opt/homebrew/bin:$PATH"
app="$PWD/build/Ocarina Synth.app"
dest="$app/Contents"
mkdir -p "$dest"/{MacOS,Helpers,Resources}
if [[ "${1:-}" != --ui ]]; then
    python3 ../sdk-midi/build.py --ram --synth
    python3 ../tools/check_r1.py ../sdk-midi/build-ram/synth/probe.elf
    PYTHONPATH=. python3 trial/trial.py stage
    loader="$OCARINA_SCRATCH/fw-AD16N/sdk/apps/app/post_build/uc03/uc03loader.bin"
    PYTHONPATH="$PWD/build/deps" python3 -m PyInstaller --noconfirm --onefile --log-level ERROR \
        --paths ../tools --paths . --specpath build --workpath build/work --distpath "$dest/Helpers" \
        --add-binary /opt/homebrew/lib/libusb-1.0.dylib:. --add-data "$loader:isd" \
        --add-data "$PWD/build/trial.template:." --name device trial/trial.py
    codesign --force -s - "$dest/Helpers/device"
    "$dest/Helpers/device" prepare "$HORI_UPDATER" | python3 -c 'import base64,sys; assert len(base64.b64decode(input(),validate=True))==408'
fi
cp ../../../src/lib/engine/synth-presets.json "$dest/Resources/"
clang -mmacosx-version-min=14.0 -include CoreFoundation/CoreFoundation.h -c USBAccess.c -o build/trial-usb.o
swiftc -DSYNTH_TRIAL -target arm64-apple-macos14.0 -import-objc-header USBAccess.h \
    Installer.swift Controls.swift Studio.swift trial/*.swift build/trial-usb.o -framework IOKit -o "$dest/MacOS/Ocarina Synth"
cat >"$dest/Info.plist" <<'PLIST'
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>cc.ocarinahero.synthtrial3</string>
<key>CFBundleExecutable</key><string>Ocarina Synth</string>
<key>CFBundleName</key><string>Ocarina Synth</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>NSRemovableVolumesUsageDescription</key><string>Load the temporary synth over USB.</string>
</dict></plist>
PLIST
codesign --force -s - "$app"
codesign --verify --deep --strict "$app"
