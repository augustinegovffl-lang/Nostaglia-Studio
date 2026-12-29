"""Looks at a finished video the way somebody would who watches it with a ruler: how the camera moves in every shot and what moves by
itself, where faces are, where words stand on the screen and how well they can be read, and how the voice rises and falls. Nothing here
says that something is good or bad. What the numbers mean is decided in src/inspect/findings.js.

Reads JSON on stdin:
    file    the video
    ffmpeg  what reads it
    width, height   the size of its picture
    cuts    when the picture changes, in seconds
    faces   the face finder, or null
    sound   the same video's sound as a 16 kHz mono WAV, or null
and prints JSON:
    shots   for every shot {"from", "to",
            "zoom":  how much larger or smaller everything gets from its first to its last picture, 1.2 for a fifth,
            "slide": how far the whole picture moves, in widths of the picture,
            "own":   how much of the picture moves by itself, apart from the camera, in percent, usually and "most" at its busiest,
            "flat":  how well one flat picture that is only moved and enlarged explains the whole shot, 0 to 1,
            "sure":  how much of the shot could be followed at all, 0 to 1}
    moments three times a second {"at", "faces": [{x, y, w, h, sure}], "words": [{x, y, w, h, letters, tall}]}. All sizes are shares of
            the picture. words: rows of letters with a dark edge, as captions are. tall: how tall its letters are
    voice   {"tone": how far the voice moves up and down, in half tones, "span": from its low to its high notes,
            "phrases": how much its height differs from phrase to phrase, "swell": the same for its loudness in dB,
            "voiced": seconds with a clear tone, "over": how far the voice is above what is heard in its pauses, in dB,
            "rests": how long its pauses are}, or null when nobody speaks
"""
import json
import subprocess
import sys
import wave

import cv2
import numpy as np

job = json.load(sys.stdin)
FPS, WIDE = 12, 448
TALL = round(WIDE * job["height"] / job["width"] / 2) * 2
SMALL = (224, round(224 * TALL / WIDE))
EACH = 4  # faces and words are looked for in every fourth picture


# ---------- The camera ----------
def follow(a, b):
    """How the whole picture moves from a to b: {zoom, x, y, trust}, with x and y in widths, or None when it can't be told."""
    points = cv2.goodFeaturesToTrack(a, 240, 0.01, 7)
    if points is None or len(points) < 20:
        return None
    there, found, _ = cv2.calcOpticalFlowPyrLK(a, b, points, None, winSize=(17, 17), maxLevel=3)
    back, again, _ = cv2.calcOpticalFlowPyrLK(b, a, there, None, winSize=(17, 17), maxLevel=3)
    good = (found.ravel() == 1) & (again.ravel() == 1) & (np.linalg.norm((back - points).reshape(-1, 2), axis=1) < 0.7)
    if good.sum() < 16:
        return None
    matrix, inside = cv2.estimateAffinePartial2D(points[good], there[good], method=cv2.RANSAC, ransacReprojThreshold=1.0, maxIters=400)
    if matrix is None:
        return None
    zoom = float(np.hypot(matrix[0, 0], matrix[1, 0]))
    middle = np.array([SMALL[0] / 2, SMALL[1] / 2, 1.0])
    moved = matrix @ middle - middle[:2]
    return {"matrix": matrix, "zoom": zoom, "x": float(moved[0]) / SMALL[0], "y": float(moved[1]) / SMALL[0], "trust": float(inside.mean())}


def apart(a, b, matrix):
    """How much of b is not explained by a after the camera's move, in percent of the picture."""
    height, width = a.shape
    moved = cv2.warpAffine(a, matrix, (width, height), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    inside = cv2.warpAffine(np.full_like(a, 255), matrix, (width, height)) > 250
    off = cv2.GaussianBlur(cv2.absdiff(moved, b), (5, 5), 0)
    return float((off[inside] > 9).mean() * 100) if inside.any() else 100.0


class Shot:
    def __init__(self, at):
        self.start, self.end, self.zoom, self.x, self.y = at, at, 1.0, 0.0, 0.0
        self.own, self.trust, self.zooms, self.path = [], [], [1.0], [(0.0, 0.0)]
        self.first = None

    def step(self, a, b, at):
        self.end = at
        self.first = a if self.first is None else self.first
        how = follow(a, b)
        if how is None or how["trust"] < 0.3 or not 0.8 < how["zoom"] < 1.25:
            self.trust.append(0.0)
            self.own.append(apart(a, b, np.float32([[1, 0, 0], [0, 1, 0]])))
            return
        self.trust.append(1.0)
        self.zoom *= how["zoom"]
        self.x += how["x"]
        self.y += how["y"]
        self.zooms.append(self.zoom)
        self.path.append((self.x, self.y))
        self.own.append(apart(a, b, how["matrix"].astype(np.float32)))

    def done(self, last):
        own = np.array(self.own or [0.0])
        zooms = np.array(self.zooms)
        path = np.array(self.path)
        whole = follow(self.first, last) if self.first is not None else None
        flat = 1 - min(1.0, apart(self.first, last, whole["matrix"].astype(np.float32)) / 30) if whole and whole["trust"] > 0.5 else 0.0
        return {
            "from": round(self.start, 2), "to": round(self.end + 1 / FPS, 2), "zoom": round(float(zooms.max() / zooms.min()) * (1 if zooms.argmax() >= zooms.argmin() else -1), 3),
            "slide": round(float(np.linalg.norm(path.max(0) - path.min(0))), 3), "own": round(float(np.median(own)), 2), "most": round(float(np.percentile(own, 90)), 2),
            "flat": round(float(flat), 2), "sure": round(float(np.mean(self.trust or [0])), 2),
        }


# ---------- Words on the screen ----------
def words_in(image):
    """Rows of letters: light shapes of about one height next to each other, each with a dark edge all around."""
    height, width = image.shape[:2]
    part = image.astype(np.int16)
    red, green, blue = part[..., 0], part[..., 1], part[..., 2]
    light = (part.min(2) > 200) | ((red > 190) & (green > 150) & (blue < 120))
    dark = part.max(2) < 95
    count, marks, about, _ = cv2.connectedComponentsWithStats(light.astype(np.uint8), connectivity=8)
    letters = []
    for n in range(1, count):
        x, y, w, h, size = about[n]
        if not (0.007 * height < h < 0.06 * height and 1 < w < 0.2 * width and size >= 0.12 * w * h):
            continue
        # The ring right around the shape has to be dark.
        x0, y0, x1, y1 = max(0, x - 3), max(0, y - 3), min(width, x + w + 3), min(height, y + h + 3)
        me = marks[y0:y1, x0:x1] == n
        ring = cv2.dilate(me.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & ~cv2.dilate(me.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
        if ring.sum() and dark[y0:y1, x0:x1][ring].mean() > 0.55:
            letters.append((x, y, w, h))
    letters.sort()
    rows = []
    for x, y, w, h in letters:
        middle = y + h / 2
        for row in rows:
            last = row[-1]
            tall = max(l[3] for l in row)
            if abs(middle - np.median([l[1] + l[3] / 2 for l in row])) < 0.5 * max(tall, h) and x - (last[0] + last[2]) < 1.6 * max(tall, h) and 0.4 < h / tall < 2.2:
                row.append((x, y, w, h))
                break
        else:
            rows.append([(x, y, w, h)])
    found = []
    for row in rows:
        left, top = min(l[0] for l in row), min(l[1] for l in row)
        right, bottom = max(l[0] + l[2] for l in row), max(l[1] + l[3] for l in row)
        if len(row) >= 3 and right - left > 0.07 * width:
            found.append({"x": round(left / width, 4), "y": round(top / height, 4), "w": round((right - left) / width, 4), "h": round((bottom - top) / height, 4),
                          "letters": len(row), "tall": round(float(np.percentile([l[3] for l in row], 80)) / height, 4)})
    return found


# ---------- Looking through the video ----------
finder = cv2.FaceDetectorYN.create(job["faces"], "", (WIDE, TALL), 0.7) if job.get("faces") else None


def faces_in(image):
    if finder is None:
        return []
    seen = finder.detect(cv2.cvtColor(image, cv2.COLOR_RGB2BGR))[1]
    return [] if seen is None else [{"x": round(float(f[0]) / WIDE, 4), "y": round(float(f[1]) / TALL, 4), "w": round(float(f[2]) / WIDE, 4), "h": round(float(f[3]) / TALL, 4), "sure": round(float(f[14]), 2)} for f in seen]


def look():
    read = subprocess.Popen([job["ffmpeg"], "-hide_banner", "-loglevel", "error", "-i", job["file"], "-map", "0:v:0", "-vf", f"fps={FPS},scale={WIDE}:{TALL}:flags=area,format=rgb24", "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    size = WIDE * TALL * 3
    cuts = sorted(job.get("cuts", []))
    shots, moments, shot, before, n = [], [], None, None, 0
    while True:
        data = read.stdout.read(size)
        if len(data) < size:
            break
        at = n / FPS
        image = np.frombuffer(data, np.uint8).reshape(TALL, WIDE, 3)
        grey = cv2.cvtColor(cv2.resize(image, SMALL, interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY)
        # A picture belongs to the next shot as soon as the cut lies behind it.
        if shot is None or any((n - 1) / FPS < c - 0.02 <= at for c in cuts):
            if shot is not None:
                shots.append(shot.done(before))
            shot = Shot(at)
        else:
            shot.step(before, grey, at)
        before = grey
        if n % EACH == 0:
            moments.append({"at": round(at, 2), "faces": faces_in(image), "words": words_in(image)})
        n += 1
    read.wait()
    if shot is not None:
        shots.append(shot.done(before))
    return shots, moments


# ---------- The voice ----------
RATE, HOP, LONG = 16000, 160, 640


def tones(sound):
    """The height of the voice every hundredth of a second, in half tones, or NaN where there is no clear one. And how loud it is, in dB."""
    count = max(0, (len(sound) - LONG) // HOP)
    loud, high = np.full(count, -90.0), np.full(count, np.nan)
    low, top = RATE // 400, RATE // 65
    window = np.hanning(LONG)
    for n in range(count):
        part = sound[n * HOP:n * HOP + LONG]
        power = float(np.mean(part ** 2))
        loud[n] = 10 * np.log10(power + 1e-9)
        if loud[n] < -48:
            continue
        part = (part - part.mean()) * window
        size = 2048
        spread = np.fft.rfft(part, size)
        same = np.fft.irfft(spread * np.conj(spread))[:top + 2]
        if same[0] <= 0:
            continue
        same = same / same[0] / (1 - np.arange(top + 2) / LONG)
        peak = low + int(np.argmax(same[low:top]))
        # The first strong peak is the tone, a later one of the same height is an octave below.
        for early in range(low + 1, peak):
            if same[early] > 0.88 * same[peak] and same[early] >= same[early - 1] and same[early] >= same[early + 1]:
                peak = early
                break
        if same[peak] > 0.55:
            high[n] = 12 * np.log2(RATE / peak / 100)
    return high, loud


def listen():
    if not job.get("sound"):
        return None
    with wave.open(job["sound"]) as w:
        sound = np.frombuffer(w.readframes(-1), np.int16).astype(np.float32) / 32768
    if len(sound) < RATE:
        return None
    high, loud = tones(sound)
    voiced = np.isfinite(high)
    if voiced.sum() < 100:
        return None
    # A jump of an octave is a slip of this ruler and no melody.
    middle = np.nanmedian(high)
    high = np.where(np.abs(high - middle) > 13, np.nan, high)
    voiced = np.isfinite(high)
    # A phrase goes on until the voice rests for a quarter of a second.
    phrases, rests, start, last = [], [], None, None
    for n in np.flatnonzero(voiced):
        if last is None or n - last > 25:
            if last is not None:
                phrases.append((start, last))
                rests.append((n - last) / 100)
            start = n
        last = n
    phrases.append((start, last))
    long = [(a, b) for a, b in phrases if np.isfinite(high[a:b + 1]).sum() >= 25]
    levels = np.array([np.nanmedian(high[a:b + 1]) for a, b in long])
    swells = np.array([10 * np.log10(np.mean(10 ** (loud[a:b + 1][np.isfinite(high[a:b + 1])] / 10))) for a, b in long])
    speech = float(np.median(loud[voiced]))
    # What is left in the pauses: the quiet end of everything between two phrases.
    between = np.concatenate([loud[b + 8:c - 8] for (_, b), (c, _) in zip(phrases, phrases[1:]) if c - b > 24] or [np.array([])])
    return {
        "tone": round(float(np.nanstd(high)), 2), "span": round(float(np.nanpercentile(high, 95) - np.nanpercentile(high, 5)), 2), "phrases": round(float(levels.std()), 2) if len(levels) > 2 else None,
        "swell": round(float(swells.std()), 2) if len(swells) > 2 else None, "count": len(long), "voiced": round(float(voiced.sum()) / 100, 1),
        "over": round(speech - float(np.median(between)), 1) if len(between) > 20 else None, "rests": round(float(np.median(rests)), 2) if rests else None,
    }


shots, moments = look()
print(json.dumps({"shots": shots, "moments": moments, "voice": listen()}))
