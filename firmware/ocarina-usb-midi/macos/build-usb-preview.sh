#!/bin/bash
# Build and validate a local preview without opening a USB device.
set -euo pipefail
cd "$(dirname "$0")"
export OCARINA_PERSISTENT_USB=1
export HORI_UPDATER="${HORI_UPDATER:-$HOME/Downloads/NSX-261 update_V077.exe}"
export OCARINA_SCRATCH="${OCARINA_SCRATCH:-$PWD/../toolchain}"
python3 ../sdk-midi/build.py --ram --synth --audio
python3 ../sdk-midi/build.py --synth --persistent-usb
for image in build-ram/audio build/persistent-usb; do
    python3 ../tools/check_r1.py "../sdk-midi/$image/probe.elf"
done
xcodebuild -project "Ocarina Hero.xcodeproj" -scheme "Ocarina Hero" -configuration Release \
    -derivedDataPath "$PWD/build/USBPreview" OCARINA_PERSISTENT_USB=1 \
    OCARINA_SCRATCH="$OCARINA_SCRATCH" HORI_UPDATER="$HORI_UPDATER" \
    MARKETING_VERSION=0.4.1 CURRENT_PROJECT_VERSION=10 OCARINA_SIGN_ID=- build
app="build/USBPreview/Build/Products/Release/Ocarina Hero.app"
zip="build/Ocarina-Hero-0.4.1-preview-macOS-arm64.zip"
codesign --verify --deep --strict "$app"
ditto -c -k --sequesterRsrc --keepParent "$app" "$zip"
folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
ditto -x -k "$zip" "$folder"
codesign --verify --deep --strict "$folder/Ocarina Hero.app"
export PACKAGED_HELPER="$folder/Ocarina Hero.app/Contents/Helpers/device"
python3 -m unittest discover -s tests -v
shasum -a 256 "$zip"
