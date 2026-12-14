#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="/Library/Frameworks/Python.framework/Versions/3.12/bin:/opt/homebrew/bin:$PATH"
name="Ocarina Hero Trial"
identifier=cc.ocarinahero.splittrial
variant=split
stage=stage
template=trial
flags=(-DSYNTH_TRIAL)
if [[ "${1:-}" == --usb ]]; then
    name="Ocarina Hero USB Trial"
    identifier=cc.ocarinahero.usbtrial
    variant=audio
    stage=stage-usb
    template=usb
    flags+=(-DUSB_TRIAL)
    shift
fi
app="$PWD/build/$name.app"
dest="$app/Contents"
mkdir -p "$dest"/{MacOS,Helpers,Resources}
if [[ "${1:-}" != --ui ]]; then
    python3 ../sdk-midi/build.py --ram --synth "--$variant"
    python3 ../tools/check_r1.py ../sdk-midi/build-ram/$variant/probe.elf
    PYTHONPATH=. python3 trial/trial.py "$stage"
    loader="$OCARINA_SCRATCH/fw-AD16N/sdk/apps/app/post_build/uc03/uc03loader.bin"
    PYTHONPATH="$PWD/build/deps" python3 -m PyInstaller --noconfirm --onefile --log-level ERROR \
        --paths ../tools --paths . --specpath build --workpath build/work --distpath "$dest/Helpers" \
        --add-binary /opt/homebrew/lib/libusb-1.0.dylib:. --add-data "$loader:isd" \
        --add-data "$PWD/build/$template.template:." --name device trial/trial.py
    codesign --force -s - "$dest/Helpers/device"
    if [[ "$variant" != audio || -n "${HORI_UPDATER:-}" ]]; then
        "$dest/Helpers/device" prepare "$HORI_UPDATER" | python3 -c 'import base64,sys; assert len(base64.b64decode(input(),validate=True))==408'
    fi
fi
cp ../desktop/wordmark.png "$dest/Resources/"
cp ../../../src/lib/engine/synth-presets.json "$dest/Resources/"
clang -mmacosx-version-min=14.0 -include CoreFoundation/CoreFoundation.h -c USBAccess.c -o build/trial-usb.o
swiftc "${flags[@]}" -target arm64-apple-macos14.0 -import-objc-header USBAccess.h \
    Installer.swift Controls.swift Studio.swift trial/*.swift build/trial-usb.o -framework IOKit -o "$dest/MacOS/$name"
cat >"$dest/Info.plist" <<PLIST
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>$identifier</string>
<key>CFBundleExecutable</key><string>$name</string>
<key>CFBundleName</key><string>$name</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>NSRemovableVolumesUsageDescription</key><string>Load the temporary synth over USB.</string>
</dict></plist>
PLIST
codesign --force -s - "$app"
codesign --verify --deep --strict "$app"
