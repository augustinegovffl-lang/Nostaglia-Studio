"""Makes the movement in a clip smooth. The video model often moves a cartoon character as in stop motion: it draws only twelve different
pictures a second and shows each of them twice. This finds every picture that only repeats the one before, and draws what belongs there
instead, with RIFE, a small model for exactly that. All other pictures stay as they are, also the first and the last.

Reads JSON on stdin:
    clip, width, height, fps   the clip
    target  where the smooth one goes, without any loss and without sound. It is only written when something had to be drawn
    model   RIFE, or null to only count
    ffmpeg  what reads and writes the clips
and prints JSON:
    moving    how many of the pictures should show something new, because something moves around that time
    repeated  how many of those only repeat the one before
    drawn     how many were drawn
"""
import json
import subprocess
import sys

import cv2
import numpy as np

job = json.load(sys.stdin)
WIDTH, HEIGHT = job["width"], job["height"]
quiet = [job["ffmpeg"], "-y", "-hide_banner", "-loglevel", "error"]

read = subprocess.run([*quiet, "-i", job["clip"], "-map", "0:v:0", "-fps_mode", "passthrough", "-vf",
                       "scale=flags=lanczos+accurate_rnd+full_chroma_int,format=rgb24", "-f", "rawvideo", "-"], capture_output=True)
if read.returncode:
    sys.exit(read.stderr.decode(errors="replace")[-600:] or "the clip could not be read")
frames = np.frombuffer(read.stdout, np.uint8).reshape(-1, HEIGHT, WIDTH, 3)

# How much changes from one picture to the next, where the most changes. The rest of the picture may stand still.
small = [cv2.cvtColor(cv2.resize(f, (144, 256), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY).astype(np.int16) for f in frames]
MOST = small[0].size // 100
off = [np.abs(b - a).ravel() for a, b in zip(small, small[1:])]
steps = np.array([np.partition(d, -MOST)[-MOST:].mean() for d in off])


# A repeat is a sudden rest: much more changes shortly before it, and shortly after it again. Who slows down and stops only does the first.
STILL, HALF, NEAR = 6, 0.5, 3
between_steps = [min(steps[max(0, i - NEAR):i].max(initial=0) if i else np.inf, steps[i + 1:i + 1 + NEAR].max(initial=0)) for i in range(len(steps))]
moving = [m > STILL for m in between_steps]
repeats = [bool(m > STILL and s < HALF * m) for s, m in zip(steps, between_steps)]

# For every repeat, the pictures before and after it that it belongs between, and how far on it is. One or two in a whole clip are only
# short rests, and stay.
between = {}
i = 0 if sum(repeats) > 3 else len(repeats)
while i < len(repeats):
    if not repeats[i]:
        i += 1
        continue
    first = i
    while i < len(repeats) and repeats[i]:
        i += 1
    # Nothing can be drawn between two different places, or after the last picture.
    if i < len(repeats) and off[i].mean() < 25:
        for k in range(first, i):
            between[k + 1] = (first, i + 1, (k + 1 - first) / (i + 1 - first))

made = {}
if between and job["model"]:
    # RIFE works in steps of 64 pixels, so the edges are continued for as long as it takes.
    high, wide = -HEIGHT % 64, -WIDTH % 64
    shape = (HEIGHT + high, WIDTH + wide)

    def draw(before, after, when):
        both = np.pad(np.concatenate([before, after], axis=2), ((0, high), (0, wide), (0, 0)), mode="edge")
        net.setInput(both.transpose(2, 0, 1)[None].astype(np.float32) / 255, "input")
        net.setInput(np.full((1, 1, *shape), when, np.float32), "time")
        out = net.forward()[0].transpose(1, 2, 0)[:HEIGHT, :WIDTH]
        return (out.clip(0, 1) * 255 + 0.5).astype(np.uint8)

    try:
        net = cv2.dnn.readNetFromONNX(job["model"])
        net.setInput(np.stack(np.meshgrid(np.linspace(-1, 1, shape[1], dtype=np.float32), np.linspace(-1, 1, shape[0], dtype=np.float32)))[None], "grid")
        net.setInput(np.array([2 / (shape[1] - 1), 2 / (shape[0] - 1)], np.float32).reshape(1, 2, 1, 1), "per")
        made = {n: draw(frames[a], frames[b], when) for n, (a, b, when) in between.items()}
    except cv2.error as err:  # OpenCV before version 5 can't do it
        print(err, file=sys.stderr)

if made:
    write = subprocess.Popen([*quiet, "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}", "-r", str(job["fps"]), "-i", "-",
                              "-c:v", "ffv1", "-pix_fmt", "bgr0", job["target"]], stdin=subprocess.PIPE)
    for n, frame in enumerate(frames):
        write.stdin.write(made.get(n, frame).tobytes())
    write.stdin.close()
    if write.wait():
        sys.exit("the smooth clip could not be written")

print(json.dumps({"moving": int(sum(moving)), "repeated": int(sum(repeats)), "drawn": len(made)}))
