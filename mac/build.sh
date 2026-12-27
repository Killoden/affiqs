#!/usr/bin/env bash
# Builds Affiqs.app and its .dmg from src/ (Ardia with affiqs.patch applied). Needs a Mac with Xcode.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"; cd "$root"
: "${VERSION:?}" "${ARCH:?}"
case "$ARCH" in arm64) label=Apple ;; x86_64) label=Intel ;; *) echo "unknown $ARCH"; exit 1 ;; esac
res=src/crates/ardia-app/resources

# our icon in every size; the layered upstream one would win over it
set_dir=$res/AppIcon.appiconset
for size in 16 32 128 256 512; do
  sips -s format png -z $size $size mac/icon.png --out "$set_dir/icon_${size}x${size}_1x.png" >/dev/null
  sips -s format png -z $((size * 2)) $((size * 2)) mac/icon.png --out "$set_dir/icon_${size}x${size}_2x.png" >/dev/null
done
rm -rf "$res/AppIcon.icon"

# the free machines have little memory: fewer things at once and no link-time pass over everything
export CARGO_BUILD_JOBS=3 CARGO_PROFILE_RELEASE_LTO=off
export ARDIA_RELEASE_VERSION="$VERSION" ARDIA_ENGINE_GH_DEADLINE=1200
bash src/scripts/build-gpui-macos.sh --release --brand release --arch "$ARCH" --out "$root/app-out"

app=app-out/Affiqs.app; rm -rf "$app"; mv app-out/Ardia.app "$app"
contents=$app/Contents
mkdir -p "$contents/Resources/Extensions"
rm -rf "$contents/Resources/Extensions/newtab"
cp -R newtab "$contents/Resources/Extensions/newtab"
cp mac/first-look.json "$contents/Resources/first-look.json"
mkdir -p "$contents/Resources/Source"
cp LICENSE LICENSE.Apache-2.0 NOTICE README.txt affiqs.patch "$contents/Resources/Source/"
for plist in "$contents/Info.plist" "$contents"/Frameworks/*.framework/Versions/Current/Helpers/*.app/Contents/Info.plist; do
  for key in CFBundleName CFBundleDisplayName; do
    value="$(plutil -extract $key raw "$plist" 2>/dev/null || true)"
    [[ "$value" != *Ardia* ]] || plutil -replace $key -string "${value//Ardia/Affiqs}" "$plist"
  done
done
plutil -replace CFBundleShortVersionString -string "$VERSION" "$contents/Info.plist"
plutil -replace CFBundleIdentifier -string com.affiqs.browser "$contents/Info.plist"

# no paid Apple signature: signed for this file only, so macOS starts it after "Open anyway"
codesign --force --deep --sign - "$app"
codesign --force --sign - --entitlements "$res/Ardia.entitlements" "$app"
codesign --verify --deep --strict "$app"
lipo -archs "$contents/MacOS/ardia"

# opens once: it must stay up for a while and load its home page folder
if [[ "$(uname -m)" == "$ARCH" ]]; then
  data="$(mktemp -d)"
  ARDIA_DATA_DIR="$data" "$contents/MacOS/ardia" >start.log 2>&1 & pid=$!
  sleep 45
  if ! kill -0 $pid 2>/dev/null; then echo "it closed by itself:"; tail -40 start.log; exit 1; fi
  screencapture -x screen.png || true
  grep -i "first-look\|new-tab" start.log || true
  kill $pid || true
fi

mkdir -p out dmg; cp -R "$app" dmg/; ln -sf /Applications dmg/Applications
hdiutil create -quiet -volname Affiqs -srcfolder dmg -ov -format ULMO "out/Affiqs-Mac-$label.dmg"
ls -lh out
