#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/Library/Frameworks/Python.framework/Versions/3.12/bin:/opt/homebrew/bin:$PATH"
dest="$TARGET_BUILD_DIR/$CONTENTS_FOLDER_PATH"
out="$PWD/build"
mkdir -p "$dest/Helpers" "$dest/Resources" "$out"
export HORI_UPDATER="${HORI_UPDATER:-$HOME/Downloads/NSX-261 update_V077.exe}"
mkdir -p build/Ocarina.iconset
env -u SDKROOT xcrun swift make-icon.swift
iconutil -c icns build/Ocarina.iconset -o "$dest/Resources/Ocarina.icns"
python3 prepare.py
resources="$out/resources"
firmware=synth_flash
if [[ "${OCARINA_PERSISTENT_USB:-0}" == 1 ]]; then
    resources="$out/usb-resources"
    firmware=persistent_usb
    cp "$resources/synth_flash.template" "$resources/$firmware.template"
fi
cp "$resources/Jieli-LICENSE.txt" "$dest/Resources/"
cp /opt/homebrew/opt/libusb/COPYING "$dest/Resources/libusb-COPYING.txt"
identity="${OCARINA_SIGN_ID:--}"
sign=(--sign "$identity")
freeze=(--onefile)
if [[ "$identity" != "-" ]]; then
    sign+=(--options runtime --timestamp)
    freeze+=(--codesign-identity "$identity")
fi
PYTHONPATH="$out/deps" python3 -m PyInstaller --noconfirm --log-level ERROR "${freeze[@]}" --paths ../tools  --specpath "$out" --workpath "$out/work" --distpath "$dest/Helpers"  --add-binary /opt/homebrew/lib/libusb-1.0.dylib:.  --add-data "$resources/uc03loader.bin:isd"  --add-data "$resources/ram.template:." --add-data "$resources/flash.template:." --add-data "$resources/synth_ram.template:." --add-data "$resources/$firmware.template:." device.py
codesign --force "${sign[@]}" --identifier cc.ocarinahero.installer.device "$dest/Helpers/device"
