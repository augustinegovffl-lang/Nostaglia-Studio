#!/bin/bash
# Installs or updates Nostalgia Studio and puts its icon on the Desktop.
# Needs no password, and never touches the videos or the AI models.
set -eu
BRANCH="${1:-main}"
HOME_DIR="$HOME/NostalgiaLocal"
APP="$HOME_DIR/app"
ICON="$HOME/Desktop/Nostalgia Studio.app"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

if curl -fs --max-time 5 http://127.0.0.1:5173/api/status 2>/dev/null | grep -q '"status":"\(running\|queued\)"'; then
  echo "A video is being made right now. Wait until it's finished, or press Stop in the app, then paste this again."
  exit 1
fi

for tool in node ffmpeg; do
  command -v "$tool" >/dev/null && continue
  command -v brew >/dev/null || { echo "Homebrew is missing. Install it from https://brew.sh, then try again."; exit 1; }
  brew install "$tool"
done

NEW="$(mktemp -d)"
trap 'rm -rf "$NEW"' EXIT
echo "Getting Nostalgia Studio..."
curl -fsSL --retry 5 -o "$NEW/app.tar.gz" \
  "https://codeload.github.com/augustinegovffl-lang/nostaglia-studio/tar.gz/refs/heads/$BRANCH"
mkdir "$NEW/app"
tar xzf "$NEW/app.tar.gz" -C "$NEW/app" --strip-components 1
[ -f "$NEW/app/server.js" ] || { echo "The download is incomplete. Try again."; exit 1; }

# Close a running copy, so the new version is the one that opens.
curl -fs --max-time 5 -X POST -H 'content-type: application/json' -d '{}' http://127.0.0.1:5173/api/quit >/dev/null 2>&1 && sleep 2 || true
mkdir -p "$HOME_DIR"
rm -rf "$APP"
mv "$NEW/app" "$APP"

rm -rf "$ICON"
osacompile -o "$ICON" \
  -e 'try' \
  -e "do shell script \"/bin/bash \" & quoted form of \"$APP/mac/launch.sh\"" \
  -e 'on error message' \
  -e 'display dialog message with title "Nostalgia Studio" buttons {"OK"} default button 1' \
  -e 'end try'
echo "DONE. From now on, double-click Nostalgia Studio on your Desktop."
/bin/bash "$APP/mac/launch.sh"
