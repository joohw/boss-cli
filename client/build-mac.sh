#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=159.0.8154.107
case "$(uname -m)" in
  arm64) arch=arm64; sha=fc62ec5f509e67da3e354f9ca1b65621965120fb7aa4dfa7e40521586b18351a ;;
  x86_64) arch=x64; sha=922ce038d97d8280ec79fe32cd64c96177673ec1633350345d68a2cc733a9ebf ;;
  *) echo "Unsupported CPU $(uname -m)" >&2; exit 1 ;;
esac
cache="$PWD/.client-build"
mkdir -p "$cache"
work=$(mktemp -d "$cache/mac.XXXXXX")
signing_keychain=''
cleanup() {
  if [[ -n "${signing_keychain:-}" ]]; then
    security delete-keychain "$signing_keychain"
  fi
  rm -rf "$work"
}
trap cleanup EXIT
case "$*" in
  "") release=false ;;
  --release)
    release=true
    source client/sign-mac.sh
    prepare_signing
    ;;
  *) echo "Usage: build-mac.sh [--release]" >&2; exit 1 ;;
esac
runtime="chrome-mac-$arch"
zip="$cache/$runtime-$version.zip"
if [[ ! -f "$zip" ]]; then
  curl -fsSL "https://storage.googleapis.com/chrome-for-testing-public/$version/mac-$arch/$runtime.zip" -o "$work/runtime.zip"
  mv "$work/runtime.zip" "$zip"
fi
echo "$sha  $zip" | shasum -a 256 -c -
ditto -x -k "$zip" "$work"
app="$work/image/Boss CLI.app"
res="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$res"
browser="$res/Google Chrome for Testing.app"
mv "$work/$runtime/Google Chrome for Testing.app" "$browser"
framework="$browser/Contents/Frameworks/Google Chrome for Testing Framework.framework/Versions/$version"
# Keep the neutral helper metadata and all Simplified Chinese UI resources.
# The GPU process still loads en.lproj; use the zh_CN strings there so the fallback UI stays Chinese.
for file in "$browser/Contents/Resources/zh_CN.lproj/InfoPlist.strings" "$framework/Resources/zh_CN.lproj/locale.pak"; do
  [[ -s "$file" ]] || { echo "Missing Simplified Chinese resource: $file" >&2; exit 1; }
done
find "$browser" -type d -name '*.lproj' ! -iname 'base.lproj' ! -name 'zh_CN.lproj' \
  ! -name 'zh_CN_FEMININE.lproj' ! -name 'zh_CN_MASCULINE.lproj' ! -name 'zh_CN_NEUTER.lproj' ! -name 'en.lproj' \
  -prune -exec rm -rf {} +
cp "$framework/Resources/zh_CN.lproj/locale.pak" "$framework/Resources/en.lproj/locale.pak"
for plist in "$browser/Contents/Info.plist" "$framework/Resources/Info.plist"; do
  plutil -replace CFBundleDevelopmentRegion -string zh_CN "$plist"
done
cp -R extension "$res/"
cli="$app/Contents/MacOS/boss"
install -m 755 dist/boss "$cli"
lipo "$cli" -verify_arch "$(uname -m)"
cp "$(go env GOROOT)/LICENSE" "$res/GO-LICENSE.txt"
cp "$(go list -m -f '{{.Dir}}' github.com/gorilla/websocket)/LICENSE" "$res/WEBSOCKET-LICENSE.txt"
cp LICENSE client/README.md client/BossCLI.icns "$res/"
install -m 755 client/boss-mac.sh "$res/boss"
cp client/Info.plist "$app/Contents/"
plutil -replace CFBundleShortVersionString -string "$(node -p "require('./package.json').version")" "$app/Contents/Info.plist"
swiftc -O client/BossCLI.swift -o "$app/Contents/MacOS/BossCLI"
if $release; then
  sign_browser "$browser"
  codesign "${sign_flags[@]}" --options runtime "$cli"
  codesign "${sign_flags[@]}" --options runtime "$app"
else
  codesign --force --sign - "$cli"
  codesign --force --sign - "$app"
fi
codesign --verify --deep --strict "$app"
"$browser/Contents/MacOS/Google Chrome for Testing" --headless=new --no-first-run \
  --user-data-dir="$work/test-profile" --allow-chrome-scheme-url --dump-dom chrome://version/ > "$work/version.html"
grep -Fq "<span>$version</span>" "$work/version.html" || { echo "Chrome headless failed to render chrome://version/" >&2; exit 1; }
"$cli" --extension-resolve "$work/test-data"
mkdir "$work/bin"
ln -s "$res/boss" "$work/bin/boss"
export_path="$work/bin:/usr/bin:/bin"
help=$(PATH="$export_path" boss help)
[[ "$help" == *"Boss CLI · 本地 CDP 控制"* && "$help" == *"boss snapshot"* ]]
if PATH="$export_path" boss invalid >"$work/stdout" 2>"$work/stderr"; then
  echo "boss accepted an invalid command" >&2
  exit 1
fi
[[ ! -s "$work/stdout" ]]
grep -Fq '[boss]' "$work/stderr"
ln -s /Applications "$work/image/Applications"
dmg="$work/BossCLI-mac-$arch.dmg"
hdiutil create -ov -format UDZO -volname 'Boss CLI' -srcfolder "$work/image" "$dmg"
if $release; then
  codesign "${sign_flags[@]}" "$dmg"
  notarize_dmg "$dmg"
fi
hdiutil verify "$dmg"
mv -f "$dmg" "$cache/"
