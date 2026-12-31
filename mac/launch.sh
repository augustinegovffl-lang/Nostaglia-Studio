#!/bin/bash
# Starts Nostalgia Studio if it isn't running yet, then opens it in the browser.
set -u
APP="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export NOSTALGIA_DATA_DIR="${NOSTALGIA_DATA_DIR:-$HOME/NostalgiaLocal/app-data}"
# The full FFmpeg can draw more, but the plain one works too.
[ -x /opt/homebrew/opt/ffmpeg-full/bin/ffmpeg ] && export FFMPEG_PATH=/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg
URL="http://127.0.0.1:${PORT:-5173}"
mkdir -p "$NOSTALGIA_DATA_DIR"
cd "$APP" || exit 1

up() { curl -fs --max-time 3 "$URL/api/status" 2>/dev/null | grep -q '"engine"'; }
if ! up; then
  nohup node server.js > "$NOSTALGIA_DATA_DIR/app.log" 2>&1 < /dev/null &
  for _ in $(seq 40); do up && break; sleep 0.5; done
fi
if up; then
  # After an update from within the app, its page is open already, see scripts/swap-app.mjs.
  [ -n "${NOSTALGIA_NO_OPEN:-}" ] || open "$URL"
elif grep -q EADDRINUSE "$NOSTALGIA_DATA_DIR/app.log" 2>/dev/null; then
  echo "An older Nostalgia Studio is still running. Close its Terminal window, then try again." >&2
  exit 1
else
  echo "Nostalgia Studio could not start. $(tail -n 3 "$NOSTALGIA_DATA_DIR/app.log" 2>/dev/null)" >&2
  exit 1
fi
