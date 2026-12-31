"""Makes the movement in a clip smooth. The video model often moves a cartoon character as in stop motion: it draws only twelve different
pictures a second and shows each of them twice, or it moves a lot in one picture and hardly in the next. This measures how everything moves
from picture to picture, chooses the pictures that would come in even steps, and draws the others anew in between, with RIFE, a small model
for exactly that. The chosen ones stay as they are, also the first and the last. On request it draws even more, so that the smooth clip has
twice as many pictures a second, or so that the camera walks at an even pace.

Something that swings past quickly, such as a hand near the camera, is too much for RIFE: it draws half hands. When the clip was filmed after
a 3D stage, the stage can tell exactly where everything was, and then nothing has to be guessed.

Reads JSON on stdin:
    clip, width, height, fps   the clip
    target  where the smooth one goes, without any loss and without sound. It is only written when something had to be drawn
    times   how many times as many pictures a second it gets, 1 by default
    walks   true when the camera walks up to something or away from it. The video model hardly moves at first and rushes at the end, so
            the clip is slowed down there and hurried on elsewhere, until it looks like somebody who walks. It stays as long as it is
    ways    what a 3D stage told about it, { file, width, height }, or null: two pictures for every one in between, with where everything was
            in the picture before it and in the one after it, see public/encounter/ways.js
    exact   whether the clip was made out of that stage itself, so that everything in it is where the stage has it
    model   RIFE, or null to only count
    ffmpeg  what reads and writes the clips
and prints JSON:
    moving    in how many of the pictures something moves
    repeated  how many of those come too early or too late, for example because they only repeat the one before
    drawn     how many were drawn
    led       how many of those with the help of the stage
    uneven    how much the steps differ before and after that: 0 when all are alike, 2 when every second one is missing
    closer    how much larger everything has become since the first picture of the smooth clip, six times a second: 1 for no change, 2 for
              twice as large
    pace      how far the liveliest tenth of the picture moves by itself, without the camera, twelve times a second, in thousandths of the
              picture's width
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
COUNT = len(frames)
TIMES = job.get("times") or 1
LONG = (COUNT - 1) * TIMES + 1

# ---------- How everything moves ----------
# How far each of about 2000 points moves from every picture to the next, in thousandths of the picture's width.
SCALE = min(1, 512 / max(WIDTH, HEIGHT))
size = (round(WIDTH * SCALE), round(HEIGHT * SCALE))
small = [cv2.cvtColor(cv2.resize(f, size, interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY) for f in frames]
flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
EVERY = max(2, round(max(size) / 64))


def steps_in(pictures):
    found = np.array([flow.calc(a, b, None)[EVERY // 2::EVERY, EVERY // 2::EVERY] for a, b in zip(pictures, pictures[1:])], np.float32)
    return found.reshape(len(pictures) - 1, -1, 2) * 1000 / size[0]


steps = steps_in(small)
# Less than this nobody sees.
SEEN = 1.5


def length(v):
    return np.linalg.norm(v, axis=-1)


def much(steps):
    fast = length(steps)
    return (fast * (fast > SEEN)).sum(axis=1)


# How much moves in each step, and around it.
amount = much(steps)
usual = np.array([amount[max(0, i - 3):i + 4].mean() for i in range(COUNT - 1)])
# Less than a point in thirty that just about moves is nothing that has to be even.
LITTLE = SEEN * steps.shape[1] / 30
moving = usual > LITTLE


# How much closer the camera comes with every step: everything moves away from one point, the more, the further away from it. Whatever
# moves by itself, such as somebody who waves, is outvoted by the rest.
rows, columns = [np.arange(EVERY // 2, n, EVERY) for n in size[::-1]]
spots = np.stack(np.meshgrid(columns, rows), axis=-1).reshape(-1, 2).astype(np.float32) * 1000 / size[0]
spots -= spots.mean(axis=0)


def camera(step):
    """How much closer the camera comes in this step, and how far every point moves by itself besides."""
    trust, by = np.ones(len(spots)), 0.0
    for _ in range(4):
        there, moved = (np.average(v, axis=0, weights=trust) for v in (spots, step))
        by = float((trust[:, None] * (spots - there) * (step - moved)).sum() / (trust * ((spots - there) ** 2).sum(axis=1)).sum())
        off = length(step - moved - by * (spots - there))
        trust = 1 / (1 + (off / max(0.3, float(np.median(off)))) ** 2)
    return by, off


def unevenness(steps):
    """How much the steps differ from one to the next, compared with how much moves at all."""
    v = length(steps)
    seen = np.maximum(v[1:], v[:-1]) > SEEN
    all_ = ((v[1:] + v[:-1]) / 2 * seen).sum()
    return float((length(steps[1:] - steps[:-1]) * seen).sum() / all_) if all_ > LITTLE else 0.0


# ---------- Which pictures to keep ----------
# How much of picture b, moved back to where it was in picture a, looks different from it, in percent. A picture in between would show
# ghosts there.
grid = np.stack(np.meshgrid(np.arange(size[0]), np.arange(size[1])), axis=-1).astype(np.float32)


def differs(a, b):
    back = cv2.remap(small[b], grid + flow.calc(small[a], small[b], None), None, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return float((cv2.GaussianBlur(cv2.absdiff(back, small[a]), (5, 5), 0) > 18).mean() * 100)


# MOST: how far apart two pictures that stay may be. PRICE: how much more even it has to get for every picture that is drawn, compared with
# how much moves there. A drawn picture is a little softer than a real one, and more so, the further apart its neighbours are.
MOST, PRICE = 3, 0.5
known = {}


def price(a, b):
    if b - a < 2:
        return 0
    if (a, b) not in known:
        known[a, b] = differs(a, b)
    # Where a quarter of the picture is another one, nothing can be drawn in between.
    if known[a, b] > 25:
        return np.inf
    return (b - a - 1) * PRICE * (1.6 if b - a > 2 else 1) * (1 + (known[a, b] / 2) ** 2) * max(LITTLE, usual[a:b].mean())


def choose():
    """The pictures that stay, so that as little as possible changes from one step to the next."""
    where = np.concatenate([np.zeros((1, *steps.shape[1:]), np.float32), np.cumsum(steps, axis=0)])
    # best[b][g]: the least that has been paid when picture b stays and the one before it that stays is g pictures away.
    best = np.full((COUNT, MOST + 1), np.inf)
    before = np.zeros((COUNT, MOST + 1), int)
    for g in range(1, min(MOST, COUNT - 1) + 1):
        best[g, g] = price(0, g)
    for b in range(1, COUNT - 1):
        came = {g: (where[b] - where[b - g]) / g for g in range(1, MOST + 1) if best[b, g] < np.inf}
        for h in range(1, min(MOST, COUNT - 1 - b) + 1):
            goes = (where[b + h] - where[b]) / h
            costs = price(b, b + h)
            for g, v in came.items():
                seen = np.maximum(length(v), length(goes)) > SEEN * 2 / 3
                total = best[b, g] + costs + (length(v - goes) * seen).sum()
                if total < best[b + h, h]:
                    best[b + h, h], before[b + h, h] = total, g
    b, g = COUNT - 1, int(best[COUNT - 1].argmin())
    stay = [b]
    while b > 0:
        b, g = b - g, int(before[b, g])
        stay.append(b)
    return stay[::-1]


# ---------- What the stage told ----------
ways = job.get("ways") if TIMES == 2 and COUNT > 1 else None
if ways:
    # As large as the clip and cut to its shape: which point of theirs belongs to every point of the clip.
    LARGER = max(WIDTH / ways["width"], HEIGHT / ways["height"])
    across, down = (((np.arange(n) - (n - 1) / 2) / LARGER + (m - 1) / 2).round().astype(int).clip(0, m - 1) for n, m in ((WIDTH, ways["width"]), (HEIGHT, ways["height"])))


def told():
    """The pictures of the ways, one after the other."""
    long = ways["width"] * ways["height"] * 3
    with subprocess.Popen([*quiet, "-i", ways["file"], "-map", "0:v:0", "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE) as film:
        try:
            while len(picture := film.stdout.read(long)) == long:
                yield np.frombuffer(picture, np.uint8).reshape(ways["height"], ways["width"], 3)
        finally:
            film.kill()


def way(colours):
    """How far to the right and down everything was from where it is, in points of the clip, and whether it was to be seen."""
    red, green, blue = np.moveaxis(colours.astype(np.int32), -1, 0)
    seen = (red | green | blue) > 0
    far = np.stack([red << 4 | green >> 4, (green & 15) << 8 | blue], axis=-1) - 2048
    return (far * seen[..., None]).astype(np.float32) / 8 * LARGER, seen


def not_standing():
    """Where the stage tells how everything moves, uneven steps are meant like that: a hand swings, a head nods. Only pictures that stand still
    while it goes on there don't stay."""
    global ways
    spots = np.ix_(down[EVERY // 2::EVERY * 2], across[EVERY // 2::EVERY * 2])
    seen = [way(picture[spots]) for picture in told()]
    if len(seen) != (COUNT - 1) * 2:
        print(f"the stage told {len(seen)} pictures instead of {(COUNT - 1) * 2}", file=sys.stderr)
        ways = None
    if not ways or job.get("exact"):
        return list(range(COUNT))
    there = np.array([much(((b - a) * (one & other)[..., None]).reshape(1, -1, 2) * 1000 / WIDTH)[0] / one.size for (a, one), (b, other) in zip(seen[::2], seen[1::2])])
    changed = np.array([cv2.absdiff(a, b).mean() for a, b in zip(small, small[1:])])
    stay = [0]
    for n in range(1, COUNT):
        around = slice(max(0, n - 4), n + 3)
        goes_on = there[n - 1] > max(SEEN / 30, there[around].mean() / 2)
        if n == COUNT - 1 or n - stay[-1] >= MOST or not goes_on or changed[n - 1] > np.percentile(changed[around], 75) / 4:
            stay.append(n)
    return stay


# The pairs of pictures that stay, with others in between that don't. When those are only a few in a whole clip, they are short rests, and
# stay too. Movement that is about as even as that of a real camera, 0.2, is left alone.
pairs = []
if ways:
    stay = not_standing()
    pairs = [(a, b) for a, b in zip(stay, stay[1:]) if b - a > 1]
elif COUNT > 2 and moving.any() and unevenness(steps) > 0.3:
    stay = choose()
    pairs = [(a, b) for a, b in zip(stay, stay[1:]) if b - a > 1 and moving[a:b].any()]
repeated = sum(b - a - 1 for a, b in pairs)
if repeated <= 3 and not ways:
    pairs, repeated = [], 0

even = steps.copy()
for a, b in pairs:
    even[a:b] = steps[a:b].mean(axis=0)

gone = {n for a, b in pairs for n in range(a + 1, b)}
rest = [n for n in range(COUNT) if n not in gone]

# ---------- The pace of somebody who walks ----------
# How much closer everything is in every picture, once the steps are even.
turns = [camera(s) for s in even]
near = np.exp(np.concatenate([[0], np.cumsum([by for by, _ in turns])])) if COUNT > 1 else np.ones(1)
# How far the liveliest tenth of the picture moves by itself, twelve times a second. The film is as fast as it was filmed there.
lively = [float(np.sort(off)[-(len(off) // 10):].mean()) for _, off in turns]
TWELFTH = max(1, round(job["fps"] / 12))
pace = [round(sum(lively[n:n + TWELFTH]), 1) for n in range(0, len(lively) - TWELFTH + 1, TWELFTH)]
# How much slower and faster than it was filmed any moment may become. At the very end the camera may nearly stand still, because it does so
# when the next part begins. A walk that is cut off there would look like a jerk.
SLOWEST, FASTEST, STOPS = 0.35, 2.4, 0.03


def mean(values, wide):
    wide = int(wide) // 2 * 2 + 1
    return np.convolve(np.pad(values, wide // 2, mode="edge"), np.ones(wide) / wide, mode="valid")


def walked():
    """When every picture of the smooth clip was filmed, in pictures of the clip."""
    as_it_was = np.arange(LONG) / TIMES
    far = 1 / mean(near, job["fps"] / 4)
    way = far[-1] - far[0]
    if not job.get("walks") or abs(np.log(far[-1] / far[0])) < np.log(1.25):
        return as_it_was
    # Somebody who walks sets out, keeps the same pace, and comes to a stop.
    along = np.linspace(0, 1, LONG)
    pace = np.minimum(1, np.minimum(along / 0.2, (1 - along) / 0.3)) + 0.02
    wanted = np.concatenate([[0], np.cumsum((pace[1:] + pace[:-1]) / 2)])
    done = np.maximum.accumulate((far - far[0]) / way) + np.arange(COUNT) * 1e-4
    when = np.interp(wanted / wanted[-1], (done - done[0]) / (done[-1] - done[0]), np.arange(COUNT))
    speed = np.diff(when) * TIMES
    # The whole clip has to fit in again, within what is allowed.
    slowest = np.interp(along[1:], [0.72, 0.94, 1], [SLOWEST, 2 * STOPS, STOPS])
    low, high = 0.01, 100
    for _ in range(60):
        middle = (low * high) ** 0.5
        low, high = (middle, high) if np.clip(speed * middle, slowest, FASTEST).mean() < 1 else (low, middle)
    speed = mean(np.clip(speed * low, slowest, FASTEST), job["fps"] * TIMES / 6)
    when = np.concatenate([[0], np.cumsum(speed)])
    return when * (COUNT - 1) / when[-1]


filmed = walked()
# For every picture that is drawn, counted in pictures of the smooth clip, the two that it belongs between, and how far on it is.
between = {}
for k, n in enumerate(filmed):
    b = int(np.searchsorted(rest, n - 1e-6))
    a, b = rest[max(0, b - 1)], rest[b]
    if a < n - 0.03 and n < b - 0.03:
        between[k] = (a, b, (n - a) / (b - a))


# How much of what there is to see in a picture, such as eyes and edges, on a small copy.
def detail(image):
    grey = cv2.GaussianBlur(cv2.cvtColor(image, cv2.COLOR_RGB2GRAY).astype(np.float32), (3, 3), 0)
    return cv2.resize(np.abs(cv2.Laplacian(grey, cv2.CV_32F)), size, interpolation=cv2.INTER_AREA)


# Where somebody jumps from one place to another, two half faces come out instead of one. Then something that moves has lost half of what
# there was to see in both of its neighbours.
def is_ghost(image, before, after):
    now = cv2.cvtColor(cv2.resize(image, size, interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY)
    wide = (max(3, round(size[0] / 12) | 1),) * 2
    want, far = 0, 0
    for n in (before, after):
        way = flow.calc(now, small[n], None)
        want = want + cv2.remap(detail(frames[n]), grid + way, None, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) / 2
        far = np.maximum(far, length(way))
    want, have, far = (cv2.blur(v.astype(np.float32), wide) for v in (want, detail(image), far))
    clear = (want > 2) & (far > size[0] / 200)
    return bool((have[clear] < want[clear] / 2).any())


# ---------- After the stage ----------
whole = np.stack(np.meshgrid(np.arange(WIDTH), np.arange(HEIGHT)), axis=-1).astype(np.float32)


def led(a, b, when, pictures):
    """The picture in between, out of both neighbours, with everything moved to where the stage has it. What one of them can't show, because a
    hand was in front of it, comes from the other. And where the clip doesn't follow the stage: there the two don't look alike."""
    moved, sure = [], []
    for n, colours in zip((a, b), pictures):
        far, seen = way(colours[np.ix_(down, across)])
        moved.append(cv2.remap(frames[n], whole + far, None, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32))
        # Close to the edge of a hand there is a little of that hand on what is beside it.
        sure.append((cv2.GaussianBlur(cv2.erode(seen.astype(np.float32), np.ones((5, 5))), (0, 0), 1) + 0.01) * seen)
    one, other = sure[0] * (1 - when), sure[1] * when
    known = one + other
    image = (moved[0] * one[..., None] + moved[1] * other[..., None]) / np.maximum(known, 1e-6)[..., None]
    # What neither of them shows, a thin line at an edge, looks like what is around it.
    here, blank = (known > 0).astype(np.float32), known == 0
    image *= here[..., None]
    for wide in (1.2, 3, 8, 40):
        if not blank.any():
            break
        around = cv2.GaussianBlur(here, (0, 0), wide)
        near = blank & (around > 0.02)
        image[near] = cv2.GaussianBlur(image * here[..., None], (0, 0), wide)[near] / around[near][..., None]
        blank &= ~near
    apart = cv2.GaussianBlur(cv2.resize(np.abs(moved[0] - moved[1]).mean(axis=2), size, interpolation=cv2.INTER_AREA), (5, 5), 0) > 18
    return np.clip(image + 0.5, 0, 255).astype(np.uint8), apart & (cv2.resize(np.minimum(*sure), size, interpolation=cv2.INTER_AREA) > 0.5)


# ---------- Drawing them ----------
# RIFE works in steps of 64 pixels, so the edges are continued for as long as it takes.
high, wide = -HEIGHT % 64, -WIDTH % 64
shape = (HEIGHT + high, WIDTH + wide)


def rife():
    net = cv2.dnn.readNetFromONNX(job["model"])
    net.setInput(np.stack(np.meshgrid(np.linspace(-1, 1, shape[1], dtype=np.float32), np.linspace(-1, 1, shape[0], dtype=np.float32)))[None], "grid")
    net.setInput(np.array([2 / (shape[1] - 1), 2 / (shape[0] - 1)], np.float32).reshape(1, 2, 1, 1), "per")

    def draw(before, after, when):
        both = np.pad(np.concatenate([before, after], axis=2), ((0, high), (0, wide), (0, 0)), mode="edge")
        net.setInput(both.transpose(2, 0, 1)[None].astype(np.float32) / 255, "input")
        net.setInput(np.full((1, 1, *shape), when, np.float32), "time")
        out = net.forward()[0].transpose(1, 2, 0)[:HEIGHT, :WIDTH]
        return (out.clip(0, 1) * 255 + 0.5).astype(np.uint8)

    return draw


# How much of a picture may go its own way, so that the stage still helps: with all of it, with the rest of it, and better than nothing.
FOLLOWS, NEARLY, HARDLY = 0.005, 0.04, 0.12


def in_between(draw):
    """Every picture in between that can be drawn, and how many of them are where the stage has them."""
    done, after = {}, 0
    film, last = told() if ways else None, -1
    for k, (a, b, when) in between.items():
        image, off = None, 1
        if ways and b == a + 1:
            while last < a:
                pictures = [next(film), next(film)]
                last += 1
            image, apart = led(a, b, when, pictures)
            off = 0 if job.get("exact") else apart.mean()
        elif not amount[a:b].any():
            continue  # hardly anything moves, so the picture before does as well
        if off > FOLLOWS:
            alone = draw(frames[a], frames[b], when) if draw else None
            if alone is not None and is_ghost(alone, a, b):
                alone = None
            if off > NEARLY:
                image = alone if alone is not None or off > HARDLY else image
            elif alone is not None:
                share = cv2.GaussianBlur(cv2.dilate(apart.astype(np.float32), np.ones((9, 9))), (0, 0), 3)
                share = cv2.resize(share, (WIDTH, HEIGHT), interpolation=cv2.INTER_LINEAR)[..., None]
                image = (image * (1 - share) + alone * share + 0.5).astype(np.uint8)
        if image is not None:
            done[k] = image
            after += int(off <= NEARLY)
    if film:
        film.close()
    return done, after


made, after = {}, 0
if between:
    try:
        if job["model"]:
            made, after = in_between(rife())
    except cv2.error as err:  # OpenCV before version 5 can't do it
        print(err, file=sys.stderr)
    # What the stage told is enough for most of them.
    if not made and ways:
        made, after = in_between(None)

if made:
    write = subprocess.Popen([*quiet, "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}", "-r", str(job["fps"] * TIMES), "-i", "-",
                              "-c:v", "ffv1", "-pix_fmt", "bgr0", job["target"]], stdin=subprocess.PIPE)
    for k, n in enumerate(filmed):
        write.stdin.write((made[k] if k in made else frames[min(COUNT - 1, int(n + (0.5 if job.get("walks") else 1e-6)))]).tobytes())
    write.stdin.close()
    if write.wait():
        sys.exit("the smooth clip could not be written")

closer = np.interp(filmed[::TIMES] if made else np.arange(COUNT), np.arange(COUNT), near)
print(json.dumps({"moving": int(moving.sum()), "repeated": repeated, "drawn": len(made), "led": after, "uneven": [round(unevenness(steps), 2), round(unevenness(even), 2)],
                  "closer": [round(float(v), 3) for v in closer[::max(1, round(job["fps"] / 6))]], "pace": pace}))
