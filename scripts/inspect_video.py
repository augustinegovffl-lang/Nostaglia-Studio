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
    said    from when to when every word is heard, [[from, to], …], or null
and prints JSON:
    changes when the picture turns into another one besides those cuts, for example by melting into it, which no single picture shows
    sudden  those of them that take no time, so they are cuts
    shots   for every shot, from one cut or change to the next, {"from", "to",
            "zoom":  how much larger or smaller everything gets from its first to its last picture, 1.2 for a fifth,
            "slide": how far the whole picture moves, in widths of the picture,
            "own":   how much of the picture moves by itself, apart from the camera, in percent, usually and "most" at its busiest,
            "flat":  how well one flat picture that is only moved and enlarged explains the whole shot, 0 to 1,
            "sure":  how much of the shot could be followed at all, 0 to 1}. The first one also has
            "news":  after how many seconds it shows something that its first picture did not, or null
    moments three times a second {"at", "faces": [{x, y, w, h, sure}], "words": [{x, y, w, h, letters, tall}]}. All sizes are shares of
            the picture. words: rows of letters with a dark edge, as captions are. tall: how tall its letters are
    voice   what sounds like a voice, also when it is none, so it counts only when somebody heard words in it:
            {"tone": how far the voice moves up and down, in half tones, "span": from its low to its high notes,
            "phrases": how much its height differs from phrase to phrase, "swell": the same for its loudness in dB,
            "voiced": seconds with a clear tone, "over": how far the voice is above what is always heard between its words, in dB, or
            null when it doesn't rest often and long enough to tell,
            "rests": how long its pauses are}, or null when there is nothing like it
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
# How much of the picture has to be something else before it counts as news, in percent, and for how many seconds of a video that is watched.
# In known videos a painted picture that is only enlarged stays below 9, and somebody who walks in is above 20 within a second or two.
NEWS, SOON = 12, 8
STANDING = np.float32([[1, 0, 0], [0, 1, 0]])
NEAR = 150  # so many hundredths of a second before and after a word are close to it


# ---------- The camera ----------
def track(a, b):
    """The clearest points of a, where each of them is in b, and which of them are really found there: the way back leads to where they were."""
    points = cv2.goodFeaturesToTrack(a, 240, 0.01, 7)
    if points is None or len(points) < 20:
        return None
    there, found, _ = cv2.calcOpticalFlowPyrLK(a, b, points, None, winSize=(17, 17), maxLevel=3)
    back, again, _ = cv2.calcOpticalFlowPyrLK(b, a, there, None, winSize=(17, 17), maxLevel=3)
    return points, there, (found.ravel() == 1) & (again.ravel() == 1) & (np.linalg.norm((back - points).reshape(-1, 2), axis=1) < 0.7)


def follow(a, b, tracked=None):
    """How the whole picture moves from a to b: {zoom, x, y, trust}, with x and y in widths, or None when it can't be told."""
    tracked = tracked or track(a, b)
    if tracked is None or tracked[2].sum() < 16:
        return None
    points, there, good = tracked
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
        self.first, self.whole = None, np.eye(3)
        self.news, self.other = None, 0

    def step(self, a, b, at, tracked):
        self.end = at
        self.first = a if self.first is None else self.first
        self.go_on(a, b, tracked)
        if self.start == 0 and self.news is None and at < SOON:
            self.other = self.other + 1 if self.off(b) > NEWS else 0
            if self.other == 2:
                self.news = round(at - 1 / FPS, 2)

    def go_on(self, a, b, tracked):
        how = follow(a, b, tracked)
        if how is None or how["trust"] < 0.3 or not 0.8 < how["zoom"] < 1.25:
            self.trust.append(0.0)
            self.own.append(apart(a, b, STANDING))
            return
        self.trust.append(1.0)
        self.whole = np.vstack([how["matrix"], [0, 0, 1]]) @ self.whole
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
        return {
            "from": round(self.start, 2), "to": round(self.end + 1 / FPS, 2), "zoom": round(float(zooms.max() / zooms.min()) * (1 if zooms.argmax() >= zooms.argmin() else -1), 3),
            "slide": round(float(np.linalg.norm(path.max(0) - path.min(0))), 3), "own": round(float(np.median(own)), 2), "most": round(float(np.percentile(own, 90)), 2),
            "flat": round(self.flat(last), 2), "sure": round(float(np.mean(self.trust or [0])), 2), **({"news": self.news} if self.start == 0 else {}),
        }

    def off(self, now):
        """How much of a picture its first one does not explain, wherever the camera has gone since, in percent. That all of it is a little
        lighter, as in the first moment of many clips, is no news."""
        height, width = now.shape
        now = cv2.convertScaleAbs(now, alpha=1, beta=float(self.first.mean() - now.mean()))
        there = cv2.warpAffine(self.first, self.whole[:2].astype(np.float32), (width, height), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        rest = follow(there, now)
        whole = np.vstack([rest["matrix"], [0, 0, 1]]) @ self.whole if rest is not None and rest["trust"] >= 0.5 else self.whole
        return min(apart(self.first, now, whole[:2].astype(np.float32)), apart(self.first, now, STANDING))

    def flat(self, last):
        """Moves the first picture along with the camera and lays it on the last one. All the small steps together end a little beside it, so
        what is left is followed once more."""
        if self.first is None:
            return 0.0
        height, width = last.shape
        there = cv2.warpAffine(self.first, self.whole[:2].astype(np.float32), (width, height), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        rest = follow(there, last)
        if rest is None or rest["trust"] < 0.5:
            return 0.0
        whole = np.vstack([rest["matrix"], [0, 0, 1]]) @ self.whole
        return 1 - min(1.0, apart(self.first, last, whole[:2].astype(np.float32)) / 30)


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


# ---------- When the picture turns into another one ----------
TINY, REACH = (56, 100), 4  # a third of a second to each side


def like(a, b):
    """1 for the same picture, 0 for two that have nothing in common. How light they are makes no difference."""
    a, b = a - a.mean(), b - b.mean()
    return float((a * b).sum() / np.sqrt((a * a).sum() * (b * b).sum() + 1e-6))


def same_place(greys, n):
    """Whether the points of the picture before are found again in the one after. Then somebody ran past, or the camera moved, and that is all.
    In known videos another place had none of them, and the same place at least one of twenty."""
    for reach in (REACH, REACH * 3 // 2, REACH * 2):
        tracked = track(greys[max(0, n - reach)], greys[min(len(greys) - 1, n + reach)])
        if tracked is None or tracked[2].sum() < 8:
            continue
        points, there, good = tracked
        matrix, inside = cv2.estimateAffinePartial2D(points[good], there[good], method=cv2.RANSAC, ransacReprojThreshold=2.0, maxIters=1000)
        if matrix is not None and inside.sum() >= max(6, 0.04 * len(points)):
            return True
    return False


def sudden_in(tiny, tracks, cuts):
    """The cuts that nobody knew of: from one picture to the next hardly any point is found again, and right before and after it most are. In
    known videos this finds 61 of 64 cuts, and none in six films without any."""
    steps = np.array([1 - like(a, b) for a, b in zip(tiny, tiny[1:])])
    again = np.array([1.0 if t is None else t[2].mean() for t in tracks[1:]])
    around = lambda row, n: np.median(np.concatenate([row[max(0, n - 5):n], row[n + 1:n + 6]]))
    return [round((n + 1) / FPS, 2) for n in range(1, len(steps) - 1)
            if again[n] < 0.12 and around(again, n) > 0.4 and steps[n] > max(0.02, 3 * around(steps, n)) and not any(abs(c - (n + 1) / FPS) < 0.2 for c in cuts)]


def melts_in(tiny, greys, cuts):
    """Where the picture before and the one after are different, although it stands still or moves slowly on both sides."""
    count = len(tiny)
    at = lambda n: tiny[min(count - 1, max(0, n))]
    over = [like(at(n - REACH), at(n + REACH)) if REACH <= n < count - REACH else 1.0 for n in range(count)]
    found, n = [], 0
    while n < count:
        if over[n] < 0.6:
            end = n
            while end + 1 < count and over[end + 1] < 0.7:
                end += 1
            middle = (n + end) // 2
            calm = min(max(like(at(k - 2 * REACH), at(k - REACH)) for k in range(n, end + 1)), max(like(at(k + REACH), at(k + 2 * REACH)) for k in range(n, end + 1)))
            if calm > 0.85 and end - n < 2.5 * REACH and not any(abs(c - middle / FPS) < 0.4 for c in cuts) and not same_place(greys, middle):
                found.append(round((n + end) / 2 / FPS, 2))
            n = end
        n += 1
    return found


# ---------- Looking through the video ----------
finder = cv2.FaceDetectorYN.create(job["faces"], "", (WIDE, TALL), 0.7) if job.get("faces") else None


def faces_in(image):
    if finder is None:
        return []
    seen = finder.detect(cv2.cvtColor(image, cv2.COLOR_RGB2BGR))[1]
    return [] if seen is None else [{"x": round(float(f[0]) / WIDE, 4), "y": round(float(f[1]) / TALL, 4), "w": round(float(f[2]) / WIDE, 4), "h": round(float(f[3]) / TALL, 4), "sure": round(float(f[14]), 2)} for f in seen]


def lit_from(greys):
    """From which picture on a video that comes up out of the dark can really be seen. 0 for all others."""
    usual = float(np.median([g.mean() for g in greys[6:16]])) if len(greys) > 16 else 0
    if greys and greys[0].mean() < 0.6 * usual:
        return next((n for n, g in enumerate(greys[:18]) if g.mean() > 0.95 * usual), 0)
    return 0


def look():
    read = subprocess.Popen([job["ffmpeg"], "-hide_banner", "-loglevel", "error", "-i", job["file"], "-map", "0:v:0", "-vf", f"fps={FPS},scale={WIDE}:{TALL}:flags=area,format=rgb24", "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    size = WIDE * TALL * 3
    moments, greys, tiny = [], [], []
    while True:
        data = read.stdout.read(size)
        if len(data) < size:
            break
        image = np.frombuffer(data, np.uint8).reshape(TALL, WIDE, 3)
        grey = cv2.cvtColor(cv2.resize(image, SMALL, interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY)
        if len(greys) % EACH == 0:
            moments.append({"at": round(len(greys) / FPS, 2), "faces": faces_in(image), "words": words_in(image)})
        greys.append(grey)
        tiny.append(cv2.GaussianBlur(cv2.resize(grey, TINY, interpolation=cv2.INTER_AREA).astype(np.float32), (7, 7), 0))
    read.wait()
    cuts = sorted(job.get("cuts", []))
    tracks = [None] + [track(a, b) for a, b in zip(greys, greys[1:])]
    sudden = sudden_in(tiny, tracks, cuts)
    cuts = sorted(cuts + sudden)
    melts = melts_in(tiny, greys, cuts)
    shots, shot, lit = [], None, lit_from(greys)
    for n, grey in enumerate(greys):
        at = n / FPS
        if 0 < n <= lit:
            continue
        # A picture belongs to the next shot as soon as the cut lies behind it. While it melts it belongs to none.
        if any(abs(at - c) < 0.2 for c in melts):
            if shot is not None:
                shots.append(shot.done(greys[n - 1]))
            shot = None
            continue
        if shot is None or any((n - 1) / FPS < c - 0.02 <= at for c in cuts):
            if shot is not None:
                shots.append(shot.done(greys[n - 1]))
            shot = Shot(at)
        else:
            shot.step(greys[n - 1], grey, at, tracks[n])
    if shot is not None:
        shots.append(shot.done(greys[-1]))
    return sorted(sudden + melts), sudden, shots, moments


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
    # An engine and a door have a tone too. Where the words are known, only what is heard with them is the voice.
    said = sorted(job.get("said") or [])
    if said:
        there = np.zeros(len(high), bool)
        for start, end in said:
            there[max(0, round(start * 100) - 15):round(end * 100) + 15] = True
        high = np.where(there, high, np.nan)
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
    # What is left where nobody says a word. An "s" at the end of a word has no tone and is still the voice, so only words tell where that is. Somebody who only says
    # something now and then leaves long gaps, and only what is heard close to the words can be behind them.
    gaps = [(round(b * 100) + 10, round(c * 100) - 10) for (_, b), (c, _) in zip(said, said[1:]) if c - b >= 0.35]
    close = [part for b, c in gaps for part in ([(b, c)] if c - b <= 2 * NEAR else [(b, b + NEAR), (c - NEAR, c)])]
    between = np.concatenate([loud[b:c] for b, c in close] or [np.array([])])
    return {
        "tone": round(float(np.nanstd(high)), 2), "span": round(float(np.nanpercentile(high, 95) - np.nanpercentile(high, 5)), 2), "phrases": round(float(levels.std()), 2) if len(levels) > 2 else None,
        "swell": round(float(swells.std()), 2) if len(swells) > 2 else None, "count": len(long), "voiced": round(float(voiced.sum()) / 100, 1),
        # What is always there is also heard in the quiet part of the pauses. A door that slams in one of them is not behind the voice.
        "over": round(speech - float(np.percentile(between, 20)), 1) if len(gaps) >= 3 and len(between) >= 100 else None, "rests": round(float(np.median(rests)), 2) if rests else None,
    }


changes, sudden, shots, moments = look()
print(json.dumps({"changes": changes, "sudden": sudden, "shots": shots, "moments": moments, "voice": listen()}))
