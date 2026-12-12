#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build
xcodegen generate
xcodebuild -project "Ocarina MIDI.xcodeproj" -scheme "Ocarina MIDI" -configuration Release -derivedDataPath "$PWD/build/Derived" OCARINA_SCRATCH="${OCARINA_SCRATCH:-}" HORI_UPDATER="${HORI_UPDATER:-}" build
app="build/Derived/Build/Products/Release/Ocarina MIDI.app"
codesign --verify --deep --strict "$app"
ditto -c -k --sequesterRsrc --keepParent "$app" "build/Ocarina MIDI Preview.zip"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ditto -x -k "build/Ocarina MIDI Preview.zip" "$tmp"
codesign --verify --deep --strict "$tmp/Ocarina MIDI.app"
export PACKAGED_HELPER="$tmp/Ocarina MIDI.app/Contents/Helpers/device"
export HORI_UPDATER="${HORI_UPDATER:-$HOME/Downloads/NSX-261 update_V077.exe}"
python3 -m unittest discover -s tests -v
