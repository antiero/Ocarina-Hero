#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/Library/Frameworks/Python.framework/Versions/3.12/bin:/opt/homebrew/bin:$PATH"
dest="$TARGET_BUILD_DIR/$CONTENTS_FOLDER_PATH"
out="$PWD/build"
mkdir -p "$dest/Helpers" "$dest/Resources" "$out"
export HORI_UPDATER="${HORI_UPDATER:-$HOME/Downloads/NSX-261 update_V077.exe}"
python3 prepare.py
cp "$out/resources/Jieli-LICENSE.txt" "$dest/Resources/"
cp /opt/homebrew/opt/libusb/COPYING "$dest/Resources/libusb-COPYING.txt"
PYTHONPATH="$out/deps" python3 -m PyInstaller --noconfirm --log-level ERROR --onefile --paths ../tools  --specpath "$out" --workpath "$out/work" --distpath "$dest/Helpers"  --add-binary /opt/homebrew/lib/libusb-1.0.dylib:.  --add-data "$out/resources/uc03loader.bin:isd"  --add-data "$out/resources/ram.template:." --add-data "$out/resources/flash.template:." device.py
codesign --force --sign "${EXPANDED_CODE_SIGN_IDENTITY:--}" --identifier cc.ocarinahero.installer.device "$dest/Helpers/device"
