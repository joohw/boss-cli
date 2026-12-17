#!/bin/sh
set -eu

# The installer creates one absolute symlink to Contents/Resources/boss.
entry=$0
if [ -L "$entry" ]; then
  entry=$(/usr/bin/readlink "$entry")
fi
resources=${entry%/*}
exec "$resources/../MacOS/node" "$resources/cli/index.js" "$@"
