# Sourced by build-mac.sh for explicit release builds only.
prepare_signing() {
  local name password identity previous_mask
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
  security create-keychain -p "$password" "$work/signing.keychain-db"
  signing_keychain="$work/signing.keychain-db"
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
  sign_flags=(--force --timestamp --keychain "$signing_keychain" --sign "$identity")
  umask "$previous_mask"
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
