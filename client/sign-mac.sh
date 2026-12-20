# Sourced by build-mac.sh for explicit release builds only.
prepare_signing() {
  local name password identity previous_mask entry
  local keychains=("$work/signing.keychain-db")
  for name in CSC_LINK CSC_KEY_PASSWORD APPLE_API_KEY_CONTENT APPLE_API_KEY_ID APPLE_API_ISSUER APPLE_TEAM_ID; do
    if [[ -z "${!name:-}" ]]; then
      echo "Missing macOS signing secret: $name" >&2
      return 1
    fi
  done
  previous_mask=$(umask)
  umask 077
  printf '%s' "$CSC_LINK" | /usr/bin/base64 -D > "$work/developer.p12"
  printf '%s\n' "$APPLE_API_KEY_CONTENT" > "$work/key.p8"
  unset CSC_LINK APPLE_API_KEY_CONTENT
  password=$(openssl rand -hex 32)
  while IFS= read -r entry; do
    keychains+=("$entry")
  done < <(security list-keychains -d user | sed -E 's/^[[:space:]]*"//;s/"$//')
  security create-keychain -p "$password" "${keychains[0]}"
  signing_keychain="${keychains[0]}"
  # codesign resolves the certificate chain through the user's search list.
  # delete-keychain removes this temporary entry during cleanup.
  security list-keychains -d user -s "${keychains[@]}"
  security unlock-keychain -p "$password" "$signing_keychain"
  security import "$work/developer.p12" -k "$signing_keychain" -P "$CSC_KEY_PASSWORD" -T /usr/bin/codesign
  unset CSC_KEY_PASSWORD
  security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$signing_keychain" >/dev/null
  identity=$(security find-identity -v -p codesigning "$signing_keychain" |
    awk -v team="($APPLE_TEAM_ID)" '/Developer ID Application:/ && index($0,team) {print $2}')
  if [[ ! "$identity" =~ ^[0-9A-Fa-f]{40}$ ]]; then
    echo "Expected one valid Developer ID Application certificate for team $APPLE_TEAM_ID" >&2
    return 1
  fi
  sign_flags=(--force --timestamp --verbose --sign "$identity")
  umask "$previous_mask"
}

sign_browser() {
  local browser="$1" framework contents helper
  framework="$browser/Contents/Frameworks/Google Chrome for Testing Framework.framework"
  contents="$framework/Versions/$version"
  local flags=("${sign_flags[@]}" --options runtime)
  # The pinned Chrome for Testing builds contain unsigned binaries. Sign inside out.
  codesign --verify --strict "$contents/Libraries/WidevineCdm/_platform_specific/mac_$arch/libwidevinecdm.dylib"
  for helper in "$contents"/Libraries/*.dylib "$contents"/Helpers/{app_mode_loader,chrome_crashpad_handler,web_app_shortcut_copier}; do
    codesign "${flags[@]}" "$helper"
  done
  for helper in "$contents"/Helpers/*.app; do
    case "$helper" in
      *Renderer\).app|*GPU\).app)
        codesign "${flags[@]}" --entitlements client/chrome-jit-entitlements.plist "$helper" ;;
      *) codesign "${flags[@]}" "$helper" ;;
    esac
  done
  codesign "${flags[@]}" "$framework"
  codesign "${flags[@]}" "$browser"
  codesign --verify --deep --strict "$browser"
}

notarize_dmg() {
  local image=$1 status submission
  local auth=(--key "$work/key.p8" --key-id "$APPLE_API_KEY_ID" --issuer "$APPLE_API_ISSUER")
  xcrun notarytool submit "$image" "${auth[@]}" --wait --output-format json > "$work/result.json"
  status=$(plutil -extract status raw "$work/result.json")
  submission=$(plutil -extract id raw "$work/result.json")
  if [[ "$status" != Accepted ]]; then
    echo "Notarization $submission: $status" >&2
    xcrun notarytool log "$submission" "${auth[@]}" >&2
    return 1
  fi
  xcrun stapler staple "$image"
  xcrun stapler validate "$image"
  spctl --assess --type open --context context:primary-signature --verbose "$image"
}
