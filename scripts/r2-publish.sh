#!/usr/bin/env bash
set -euo pipefail
bucket=boss-cli-releases
immutable='public, max-age=31536000, immutable'
fresh='no-cache, must-revalidate'

put() {
  wrangler r2 object put "$bucket/$1" --remote --file "$2" --cache-control "$3" --content-type "$4"
}

case "$1" in
  desktop)
    version="$GITHUB_REF_NAME"
    [[ "$version" == "v$(node -p "require('./package.json').version")" ]] || { echo "Invalid desktop tag $version" >&2; exit 1; }
    cd installers
    files=(BossCLI-win-x64.exe BossCLI-mac-arm64.dmg BossCLI-mac-x64.dmg)
    sha256sum "${files[@]}" > SHA256SUMS
    for file in "${files[@]}" SHA256SUMS; do
      put "desktop/$version/$file" "$file" "$immutable" application/octet-stream
    done
    for file in "${files[@]}" SHA256SUMS; do
      put "desktop/latest/$file" "$file" "$fresh" application/octet-stream
    done
    printf '%s' "$version" > latest.txt
    put desktop/latest.txt latest.txt "$fresh" text/plain
    ;;
  extension)
    version="${GITHUB_REF_NAME#extension-v}"
    [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || exit 1
    put "extension/v1/$version.json" extension-bundle.json "$immutable" application/json
    printf '%s' "$version" > latest.txt
    put extension/v1/latest.txt latest.txt "$fresh" text/plain
    ;;
  *) echo "Expected desktop or extension" >&2; exit 1 ;;
esac
