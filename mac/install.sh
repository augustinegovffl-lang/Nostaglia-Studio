#!/bin/bash
# Installs or updates Nostalgia Studio and puts its icon on the Desktop.
# Needs no password, and never touches the videos or the picture and video models.
# The first time, it also downloads the town narrator's voice (Kokoro, Apache 2.0, about 350 MB). The large emotional voice (Maya1, 3.6 GB)
# is only added when somebody says yes to it.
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

# The part that talks to Claude. It does nothing until somebody adds their own key in the app.
(cd "$NEW/app" && npm ci --omit=dev --no-audit --no-fund --loglevel=error) ||
  echo "The part that talks to Claude could not be added, so the free writer writes the scripts for now. Paste the same line again later to retry."

VOICE="$HOME_DIR/voice"
MODEL="kokoro-multi-lang-v1_0"
SUM="b40f62b166ac8164b0627ef48a0b358eda0985e272fb03ef5252e7206305da11"
add_narrator() {
  [ -f "$VOICE/$MODEL/model.onnx" ] && [ -x "$VOICE/venv/bin/python" ] && return 0
  echo "Adding the town narrator's voice. It's a free download of about 350 MB, and only happens once."
  mkdir -p "$VOICE" || return 1
  local py="$VOICE/venv/bin/python"
  rm -rf "$VOICE/venv"
  if command -v uv >/dev/null; then
    uv venv -q --python 3.12 "$VOICE/venv" && uv pip install -q --python "$py" sherpa-onnx==2.0.4 numpy || return 1
  else
    local base="$HOME_DIR/venv/bin/python"
    [ -x "$base" ] || base=python3
    "$base" -m venv "$VOICE/venv" && "$py" -m pip install -q --disable-pip-version-check sherpa-onnx==2.0.4 numpy || return 1
  fi
  "$py" -c 'import numpy, sherpa_onnx' || return 1
  # Big downloads can break off, so carry on from where the last try stopped.
  local pack="$VOICE/voice.tar.bz2" try
  for try in $(seq 30); do
    curl -fL --progress-bar -C - -o "$pack" "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/$MODEL.tar.bz2" && break
    [ $? = 22 ] && rm -f "$pack" # the server refused to carry on, so start again
    [ "$try" = 30 ] && return 1
    sleep 2
  done
  rm -rf "$VOICE/new" && mkdir "$VOICE/new" && tar xjf "$pack" -C "$VOICE/new"
  if [ "$(shasum -a 256 "$VOICE/new/$MODEL/model.onnx" 2>/dev/null | cut -d' ' -f1)" != "$SUM" ]; then
    rm -rf "$pack" "$VOICE/new"
    return 1
  fi
  rm -rf "$VOICE/$MODEL" && mv "$VOICE/new/$MODEL" "$VOICE/$MODEL" && rm -rf "$pack" "$VOICE/new"
}
add_narrator || echo "The town narrator could not be added, so the app uses a Mac voice for now. Paste the same line again later to retry."

# Hears the words in clips people film themselves, for the captions.
add_listener() {
  local ear="$VOICE/parakeet-110m-en" name="sherpa-onnx-nemo-parakeet_tdt_ctc_110m-en-36000-int8" pack="$VOICE/ear.tar.bz2" try
  [ -f "$ear/model.int8.onnx" ] && return 0
  echo "Adding the part that hears words for captions. It's a free download of about 100 MB, and only happens once."
  mkdir -p "$VOICE" || return 1
  for try in $(seq 30); do
    curl -fL --progress-bar -C - -o "$pack" "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$name.tar.bz2" && break
    [ $? = 22 ] && rm -f "$pack"
    [ "$try" = 30 ] && return 1
    sleep 2
  done
  rm -rf "$VOICE/new" && mkdir "$VOICE/new" && tar xjf "$pack" -C "$VOICE/new"
  if [ "$(shasum -a 256 "$VOICE/new/$name/model.int8.onnx" 2>/dev/null | cut -d' ' -f1)" != "9177a9146cf32ee0cc8152276ef95116f312018d316be37ccf57f7efea81fc1a" ]; then
    rm -rf "$pack" "$VOICE/new"
    return 1
  fi
  mv "$VOICE/new/$name" "$ear" && rm -rf "$pack" "$VOICE/new"
}
add_listener || echo "Captions for your own videos could not be added. Paste the same line again later to retry."

# Your own pictures are checked for people, so nobody real ends up in a real-looking video.
add_picture_check() {
  local py="$VOICE/venv/bin/python"
  # Versions before 5 can check pictures, but not make the movement in clips smooth.
  "$py" -c 'import cv2; assert int(cv2.__version__.split(".")[0]) >= 5' 2>/dev/null && return 0
  echo "Adding the picture checker. It's a small free download, and only happens once."
  if command -v uv >/dev/null; then
    uv pip install -q --python "$py" --upgrade --only-binary :all: opencv-python-headless
  else
    "$py" -m pip install -q --disable-pip-version-check --upgrade --only-binary :all: opencv-python-headless
  fi
}
add_picture_check || echo "The picture checker could not be added, so using your own picture won't work yet. Paste the same line again later to retry."

# The emotional narrator without the internet: Maya1 (Apache 2.0) and the SNAC decoder (MIT). Large, so it is only added after a yes.
FEELING="$VOICE/maya1"
fetch() { # address, file, sha256
  [ -f "$2" ] && return 0
  local try code
  for try in $(seq 60); do
    code="$(curl -fL --progress-bar -C - -w '%{http_code}' -o "$2.part" "$1")" && break
    [ "$code" = 416 ] && break # everything was already there
    [ "$try" = 60 ] && return 1
    sleep 5
  done
  [ "$(shasum -a 256 "$2.part" | cut -d' ' -f1)" = "$3" ] || { rm -f "$2.part"; return 1; }
  mv "$2.part" "$2"
}
add_feeling() {
  local py="$VOICE/venv/bin/python" model="https://huggingface.co/nhe-ai/maya1-mlx-8Bit/resolve/67e11936cea4187fcd7179cdd7ea3b02dbe2c4b7"
  mkdir -p "$FEELING" || return 1
  if ! "$py" -c 'import onnxruntime' 2>/dev/null; then
    if command -v uv >/dev/null; then uv pip install -q --python "$py" onnxruntime
    else "$py" -m pip install -q --disable-pip-version-check onnxruntime; fi || return 1
  fi
  fetch "$model/config.json" "$FEELING/config.json" 97d362106de65504fe9b51e2072be077457aaaa7b1582308b68e65450e53ecfe &&
  fetch "$model/tokenizer.json" "$FEELING/tokenizer.json" 6c5e5b1d89b7e3738e5a5a4f93c326d8f3292ea83f9c560b8dbb6d66fb851973 &&
  fetch "$model/tokenizer_config.json" "$FEELING/tokenizer_config.json" e188e557f86c2d1893e0bb973cd868a7420472ac4c6b7de1eed398612e3c7518 &&
  fetch "$model/special_tokens_map.json" "$FEELING/special_tokens_map.json" e62d6f0f57629af1f56a526baedea0cd0b790e4b123545b416c78175c7b6513f &&
  fetch "https://huggingface.co/onnx-community/snac_24khz-ONNX/resolve/f317cdff7efb7b2a63148c9e68bbb0320fe629a1/onnx/decoder_model.onnx" "$FEELING/decoder.onnx" 9e2991fce96c3b49c508304e656052f4f6b860fe8432164fcd976eee195fd4f0 &&
  fetch "$model/model.safetensors" "$FEELING/model.safetensors" 6a6c96934cbe197e48cd622b30a8f1af8b5cb7fc6c598f483599c99f436788a1
}
offer_feeling() {
  [ -f "$FEELING/model.safetensors" ] && [ -f "$FEELING/decoder.onnx" ] && "$VOICE/venv/bin/python" -c 'import onnxruntime' 2>/dev/null && return 0
  "$HOME_DIR/venv/bin/python" -c 'import mlx_lm' 2>/dev/null || return 0 # it runs on the same tool as the free writer
  local room
  room="$(df -g "$HOME_DIR" | awk 'NR==2 {print $4}')"
  if [ "${room:-0}" -lt 10 ]; then
    echo "The emotional voice for this Mac was left out, because it needs 10 GB of free space."
    return 0
  fi
  osascript -e 'display dialog "Add the emotional narrator voice to this Mac?" & return & return & "It is free and works without ElevenLabs. The download is about 3.6 GB and only happens once." with title "Nostalgia Studio" buttons {"Not now", "Add it"} default button "Add it"' 2>/dev/null | grep -q "Add it" || return 0
  echo "Adding the emotional narrator voice, about 3.6 GB. If it breaks off, it carries on by itself."
  add_feeling || echo "The emotional voice could not be added. Paste the same line again later to carry on."
}
offer_feeling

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
