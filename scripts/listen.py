"""Writes down the words in a recording and when each one is said. Reads {"model": folder,
"sound": 16 kHz mono WAV} as JSON on stdin and prints [{"text", "start", "end"}].
"""
import json
import os
import re
import sys
import wave

import numpy as np
import sherpa_onnx

RATE = 16000
PART = 25 * RATE  # long recordings are heard in parts, cut where it is quiet

job = json.load(sys.stdin)
with wave.open(job["sound"]) as w:
    sound = np.frombuffer(w.readframes(-1), np.int16).astype(np.float32) / 32768
ear = sherpa_onnx.OfflineRecognizer.from_nemo_ctc(
    model=os.path.join(job["model"], "model.int8.onnx"), tokens=os.path.join(job["model"], "tokens.txt"), num_threads=4)


def cut(start):
    if len(sound) - start <= PART:
        return len(sound)
    look = sound[start + PART - 6 * RATE:start + PART]
    step = RATE // 10
    loud = [np.abs(look[i:i + 2 * step]).mean() for i in range(0, len(look) - 2 * step, step)]
    return start + PART - 6 * RATE + (int(np.argmin(loud)) + 1) * step


words, start = [], 0
while start < len(sound):
    end = cut(start)
    stream = ear.create_stream()
    stream.accept_waveform(RATE, sound[start:end])
    ear.decode_stream(stream)
    heard = stream.result
    fresh = True
    for token, at in zip(heard.tokens, heard.timestamps):
        at = round(start / RATE + at, 2)
        mark = re.fullmatch(r"\s*[^\w\s]+", token)
        if fresh or (token.startswith(" ") and not mark):
            words.append({"text": token.strip(), "start": at, "end": at})
            fresh = False
        else:
            words[-1]["text"] += token.strip()
        if not mark:
            words[-1]["end"] = at
    start = end

for i, word in enumerate(words):
    following = words[i + 1]["start"] if i + 1 < len(words) else len(sound) / RATE
    # The last letters go on a little after the moment they were heard.
    word["end"] = round(min(following, word["end"] + 0.45), 2)
print(json.dumps([w for w in words if re.search(r"\w", w["text"])]))
