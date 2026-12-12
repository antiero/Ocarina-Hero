#!/bin/bash
# Run after a clean Developer ID build and the packaged tests.
set -euo pipefail
cd "$(dirname "$0")"
: "${NOTARY_PROFILE:?Set NOTARY_PROFILE to your notarytool Keychain profile}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
zip="$PWD/build/Ocarina MIDI Preview.zip"
ditto -x -k "$zip" "$tmp"
app="$tmp/Ocarina MIDI.app"
codesign --verify --deep --strict "$app"
for item in "$app" "$app/Contents/Helpers/device"; do
    info=$(codesign -dvvv "$item" 2>&1)
    grep -q '^Authority=Developer ID Application:' <<<"$info"
    grep -q '^Timestamp=' <<<"$info"
    grep -q '(runtime)' <<<"$info"
done
version=$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")
out="$PWD/build/Ocarina-MIDI-$version-macOS-arm64.zip"
xcrun notarytool submit "$zip" --keychain-profile "$NOTARY_PROFILE" --wait
xcrun stapler staple "$app"
ditto -c -k --sequesterRsrc --keepParent "$app" "$tmp/release.zip"
ditto -x -k "$tmp/release.zip" "$tmp/check"
final="$tmp/check/Ocarina MIDI.app"
xcrun stapler validate "$final"
codesign --verify --deep --strict "$final"
spctl --assess --type execute --verbose=2 "$final"
export PACKAGED_HELPER="$final/Contents/Helpers/device"
export HORI_UPDATER="${HORI_UPDATER:-$HOME/Downloads/NSX-261 update_V077.exe}"
python3 -m unittest discover -s tests -v
mv "$tmp/release.zip" "$out"
shasum -a 256 "$out"
