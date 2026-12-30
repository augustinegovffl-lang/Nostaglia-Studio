"""Lays somebody's own files over a film of the video AI that was made along a drawing of the same scene, see src/animate/along.js.

The film never lies exactly on the drawing. All of it drifts by a few points, and single places move against each other. A car that is laid over it where the
drawing has it would slide on the ground. So in every picture it is measured how far the ground around each file has moved, and the file goes along with that:
it is only moved, turned and made a little larger or smaller, and never bent. It gets the light that lies there in the film.

One JSON goes in:
  film, guide   the film and the drawing that it followed, picture by picture, 24 a second, both without those files
  lead          so many pictures of both belong to the scene before. They are only looked at, so that nobody jumps where the two scenes meet
  base, pace    the film without its lead, perhaps with more pictures a second, and how many a second these are
  layer         the files with their shadows, see-through, from the first picture after the lead on. Without it nothing is laid over anything, every second
                picture is looked at, and only "pictures", "follows" and "least" come out
  things        [{"id", "at": [[left, top, right, bottom] or null, ...]}]: where each of them is in every picture of the drawing, from 0 to 1
  shown         how bright each finished picture is, from 0 to 1, when it gets dark in it, or nothing
  width, height, fps (of the layer and of what comes out), codec, target, ffmpeg
One comes out: { "pictures", "follows", "least", "things": [{ "id", "moved", "most", "same", "light" }] }. moved, most: how far a file goes along, usually and
at most, in parts of the width. same: how well the lines of the film are those of the drawing around it, from 0 to 1. light: how much brighter it is there than
in the drawing. follows, least: the same as "same" for the whole picture, usually and in the moments in which it follows the least."""
import json
import subprocess
import sys

import cv2
import numpy as np

WIDE = 432  # so many points wide it is when it is measured
STEP = 6  # every so many points of it one is looked at
UNIT = 150.0  # points, so that turning and growing count about as much as moving
CALM = 3.0  # pictures: over so many everything is evened out while the viewer stands or walks
QUICK = 0.017  # parts of the width: when a picture goes by so far from one to the next, it is evened out over half as many
FEW = 0.05
HOLD = np.array([12.0, 12.0, 3.0, 3.0])  # how much the way of the picture before counts, in the same measure as the lines of a picture. Good ones have hundreds of it
ENOUGH = 4.0  # in the same measure: with so much around it, the way of a file is known half
FAR = 0.06  # parts of the width: nothing that follows a drawing is ever so far away from it
EACH = np.triu_indices(4)


def size_of(ffmpeg, file):
    probe = ffmpeg[: -len("ffmpeg")] + "ffprobe" if ffmpeg.endswith("ffmpeg") else "ffprobe"
    said = subprocess.run([probe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file], capture_output=True, text=True).stdout.strip().split(",")
    return int(said[0]), int(said[1])


def pictures(ffmpeg, file, wide, high, pixels):
    """Every picture of a film, one after the other, in the size and the kind of points that is asked for."""
    many = {"gray": 1, "bgr24": 3, "bgra": 4}[pixels]
    scale = f"scale={wide}:{high}:flags={'area' if pixels == 'gray' else 'lanczos+accurate_rnd+full_chroma_int'}:in_color_matrix=bt709:in_range=tv:out_range=pc"
    child = subprocess.Popen([ffmpeg, "-v", "error", "-i", file, "-an", "-vf", scale, "-f", "rawvideo", "-pix_fmt", pixels, "-"], stdout=subprocess.PIPE)
    try:
        while True:
            raw = child.stdout.read(wide * high * many)
            if len(raw) < wide * high * many:
                break
            yield np.frombuffer(raw, np.uint8).reshape((high, wide, many) if many > 1 else (high, wide))
    finally:
        child.stdout.close()
        child.kill()
        child.wait()


# ---------- How far it has moved ----------
def lines(grey):
    """The lines of a picture without its light, which is another one in the film."""
    soft = cv2.GaussianBlur(grey.astype(np.float32), (0, 0), 0.9)
    mean = cv2.GaussianBlur(soft, (0, 0), 8)
    return (soft - mean) / (np.sqrt(np.maximum(0, cv2.GaussianBlur((soft - mean) ** 2, (0, 0), 8))) + 2.5)


def seen(a):
    return np.clip(128 + a * 42, 0, 255).astype(np.uint8)


def ways(a):
    """In which directions there are lines at every point. Along a line nobody can tell how far it has moved."""
    x, y = cv2.Sobel(a, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(a, cv2.CV_32F, 0, 1, ksize=3) / 8
    return [cv2.GaussianBlur(m, (0, 0), 6)[STEP // 2 :: STEP, STEP // 2 :: STEP].ravel().astype(np.float64) for m in (x * x, x * y, y * y)]


def agreeing(a, b):
    """How much every place of two pictures of lines shows the same, from 0 to 1. Where nothing is to be seen but the sky, or where the film has painted something
    else, something fits by chance as well, and that must not count: 0.35 is usual then, and 0.8 where they belong together."""
    even = lambda v: cv2.GaussianBlur(v, (0, 0), 8)
    fits = even(a * b) / np.sqrt(even(a * a) * even(b * b) + 0.02)
    return np.clip((fits - 0.45) / 0.3, 0, 1)


def fit(x, y, dx, dy, m, before, hold):
    """How something around (0, 0) has moved, as (a, b, u, v): each point by (a x - b y + u, b x + a y + v). m: how much every point can tell, in which
    direction. hold: how strongly it is held to what is known before."""
    zero, one = np.zeros_like(x), np.ones_like(x)
    right, down = [x, -y, one, zero], [y, x, zero, one]
    # What every point adds to the four equations. Only how much it is trusted changes from one round to the next.
    adds = [m[0] * p * q + m[1] * (p * s + r * q) + m[2] * r * s for i, (p, r) in enumerate(zip(right, down)) for q, s in zip(right[i:], down[i:])]
    adds = np.stack(adds + [(m[0] * dx + m[1] * dy) * p + (m[1] * dx + m[2] * dy) * r for p, r in zip(right, down)])
    size = np.maximum(1e-9, (m[0] + m[2]) / 2)
    trust, got = np.ones(len(x)), before
    for _ in range(8):
        sums = adds @ trust
        both = np.zeros((4, 4))
        both[EACH] = both.T[EACH] = sums[:10]
        got = np.linalg.solve(both + np.diag(hold), sums[10:] + hold * before)
        off = got[0] * x - got[1] * y + got[2] - dx, got[1] * x + got[0] * y + got[3] - dy
        far = np.sqrt(np.maximum(0, m[0] * off[0] ** 2 + 2 * m[1] * off[0] * off[1] + m[2] * off[1] ** 2) / size)
        trust = 1 / (1 + (far / max(0.3, 1.5 * float(np.median(far)))) ** 2) ** 2
    return got


def alike(a, b, near):
    """How well two pictures of lines fit within a part of them, from -1 to 1."""
    n = near.sum()
    a, b = a - (a * near).sum() / n, b - (b * near).sum() / n
    return float((a * b * near).sum() / max(1e-6, np.sqrt((a * a * near).sum() * (b * b * near).sum())))


class Following:
    def __init__(self, wide, high):
        self.wide, self.high = wide, high
        self.flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
        self.flow.setFinestScale(1)
        ys, xs = np.mgrid[STEP // 2 : high : STEP, STEP // 2 : wide : STEP]
        self.x, self.y = xs.ravel().astype(np.float64), ys.ravel().astype(np.float64)
        full = np.mgrid[0:high, 0:wide].astype(np.float32)
        self.fy, self.fx = full[0], full[1]
        self.last = np.zeros(4)
        self.fast = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_ULTRAFAST)
        self.before = None

    def quick(self, guide):
        """How far the drawing has gone by since the picture before, in parts of the width."""
        now = cv2.resize(guide, (144, 256), interpolation=cv2.INTER_AREA)
        way = np.median(self.fast.calc(self.before, now, None).reshape(-1, 2), 0) / 144 if self.before is not None else np.zeros(2)
        self.before = now
        return float(np.hypot(*way))

    def look(self, guide, film, boxes):
        """boxes: where the files are, in parts of the picture. Gives (how well all of it follows, [(x, y, a, b, u, v, same, sure) or None for each of them])."""
        a, b = lines(guide), lines(film)
        middle = (self.wide / 2, self.high / 2)
        x, y = (self.x - middle[0]) / UNIT, (self.y - middle[1]) / UNIT
        got = self.last
        for _ in range(2):  # it is brought back by what is known, and what is left is measured
            qx, qy = (self.fx - middle[0]) / UNIT, (self.fy - middle[1]) / UNIT
            by = [(got[0] * qx - got[1] * qy + got[2]).astype(np.float32), (got[1] * qx + got[0] * qy + got[3]).astype(np.float32)]
            back = cv2.remap(b, self.fx + by[0], self.fy + by[1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            moved = self.flow.calc(seen(a), seen(back), None)
            counts = agreeing(a, cv2.remap(back, self.fx + moved[..., 0], self.fy + moved[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE))[STEP // 2 :: STEP, STEP // 2 :: STEP].ravel().astype(np.float64) ** 2
            m = [k * counts for k in ways((a + back) / 2)]
            dx, dy = [(moved[..., k] + by[k])[STEP // 2 :: STEP, STEP // 2 :: STEP].ravel().astype(np.float64) for k in (0, 1)]
            got = fit(x, y, dx, dy, m, self.last, HOLD)
            if np.hypot(got[2], got[3]) + np.hypot(got[0], got[1]) * self.high / 2 / UNIT > FAR * self.wide:
                got = self.last  # that can't be, so nothing is known here
                m = [k * 0 for k in m]
                break
        self.last = got
        small = lambda p: p[STEP // 2 :: STEP, STEP // 2 :: STEP].ravel()
        each = []
        for box in boxes:
            if not box:
                each.append(None)
                continue
            left, top, right, bottom = box[0] * self.wide, box[1] * self.high, box[2] * self.wide, box[3] * self.high
            cx, cy = float(np.clip((left + right) / 2, 0, self.wide)), float(np.clip((top + bottom) / 2, 0, self.high))
            half = max(0.6 * (right - left), 0.6 * (bottom - top), 0.11 * self.wide)
            near = np.exp(-((self.x - cx) ** 2 + (self.y - cy) ** 2) / half ** 2)
            k = near > FEW
            ox, oy = (cx - middle[0]) / UNIT, (cy - middle[1]) / UNIT
            all_ = np.array([got[0], got[1], got[0] * ox - got[1] * oy + got[2], got[1] * ox + got[0] * oy + got[3]])
            told = [q[k] * near[k] for q in m]
            own = fit((self.x[k] - cx) / UNIT, (self.y[k] - cy) / UNIT, dx[k], dy[k], told, all_, np.array([6.0, 6.0, 0.4, 0.4]))
            enough = (told[0] + told[2]).sum() / 2
            each.append((cx, cy, *own, alike(small(a)[k], small(back)[k], near[k]), enough / (enough + ENOUGH)))
        return alike(small(a), small(back), np.ones(len(self.x))), each


def evened(values, sure, quick, calm=CALM):
    """The same curve without what trembles, and without lagging behind. sure: how much every picture can tell, 0 where nothing is known. Between those it goes
    evenly from one to the other, and beyond them it stays. quick: how far the picture goes by. When the head turns quickly the film itself comes a little too
    late for a moment, and the file has to go along with that."""
    i = np.arange(len(values), dtype=float)
    known = np.flatnonzero(sure > 0)
    out = np.zeros_like(values)
    if not len(known):
        return out
    good = np.where(sure > 0, np.maximum(0.01, sure), 0)
    quick = np.convolve(np.pad(quick, 1, mode="edge"), [0.25, 0.5, 0.25], "valid")
    for n in known:
        by = max(0.45, calm / (1 + quick[n] / QUICK))
        x = i - n
        w = good * np.exp(-0.5 * (x / by) ** 2)
        s0, s1, s2 = w.sum(), (w * x).sum(), (w * x * x).sum()
        s2 += 0.15 * by ** 2 * s0  # that it goes on in one direction is only believed when it is seen on both sides
        out[n] = (s2 * (w[:, None] * values).sum(0) - s1 * ((w * x)[:, None] * values).sum(0)) / (s0 * s2 - s1 * s1)
    for c in range(values.shape[1]):
        out[:, c] = np.interp(i, known, out[known, c])
    return out


# ---------- The light ----------
DARK = 6.0  # so much is added to both, or in a black corner any light would be a hundred times as bright
LIGHT = (0.72, 1.4)


def light(guide, film, boxes):
    """How much brighter the film is than the drawing around each file, for each of the three colours, from small pictures of both."""
    high, wide = guide.shape[:2]
    ys, xs = np.mgrid[0:high, 0:wide]
    out = []
    for box in boxes:
        if not box:
            out.append(None)
            continue
        cx, cy = np.clip((box[0] + box[2]) / 2, 0, 1) * wide, np.clip((box[1] + box[3]) / 2, 0, 1) * high
        half = max(0.6 * (box[2] - box[0]) * wide, 0.6 * (box[3] - box[1]) * high, 0.14 * wide)
        near = np.exp(-((xs - cx) ** 2 + (ys - cy) ** 2) / half ** 2)[..., None]
        out.append(tuple(((film * near).sum((0, 1)) / near.sum() + DARK) / ((guide * near).sum((0, 1)) / near.sum() + DARK)))
    return out


# ---------- Laying it over ----------
def main():
    job = json.loads(sys.stdin.read())
    cv2.setNumThreads(2)
    ffmpeg = job["ffmpeg"]
    things = job.get("things") or []
    fw, fh = size_of(ffmpeg, job["film"])
    small = (WIDE, max(2, round(WIDE * fh / fw)))
    follow = Following(*small)
    known, lit, how, quick = [[] for _ in things], [[] for _ in things], [], []
    for n, (g, f) in enumerate(zip(pictures(ffmpeg, job["guide"], *small, "bgr24"), pictures(ffmpeg, job["film"], *small, "bgr24"))):
        if n % 2 and not job.get("layer"):
            continue
        boxes = [t["at"][n] if n < len(t["at"]) else None for t in things]
        grey = cv2.cvtColor(g, cv2.COLOR_BGR2GRAY)
        quick.append(follow.quick(grey))
        same, each = follow.look(grey, cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), boxes)
        how.append(same)
        shines = light(*(cv2.resize(p, (72, 128), interpolation=cv2.INTER_AREA).astype(np.float32) for p in (g, f)), boxes)
        for k in range(len(things)):
            known[k].append(each[k])
            lit[k].append(shines[k])
        print(json.dumps({"seen": n + 1}), file=sys.stderr, flush=True)
    many = len(how)
    if not many:
        raise SystemExit("There are no pictures in it.")
    follows = {"follows": round(float(np.median(how)), 3), "least": round(float(np.percentile(how, 5)), 3)}
    if not job.get("layer"):
        print(json.dumps({"pictures": many, **follows}))
        return
    wide, high = job["width"], job["height"]
    quick = np.array(quick)
    # For every file: where it is, how it moves there, and its light, evened out. In parts of the picture, so that they count in every size.
    paths = []
    for one, shine in zip(known, lit):
        there = np.array([o is not None for o in one])
        rows = np.array([[*o[:6]] if o else [0] * 6 for o in one], float) / [small[0], small[1], UNIT, UNIT, small[0], small[0]]
        paths.append({"there": there, "rows": evened(rows, np.array([o[7] * max(0.05, o[6]) if o and o[7] > 0.1 else 0 for o in one]), quick),
                      "light": np.clip(evened(np.array([c if c else (1, 1, 1) for c in shine], float), there.astype(float), quick * 0, 3 * CALM), *LIGHT)})
    fps, total, lead, shown = job["fps"], 0, job.get("lead", 0), job.get("shown")
    out = subprocess.Popen([ffmpeg, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{wide}x{high}", "-r", str(fps), "-i", "-", "-an", "-vf",
                            "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p", *job["codec"], "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", job["target"]], stdin=subprocess.PIPE)
    # The film is smaller than what comes out, so it is a little soft. Files with sharper lines than everything around them would look as if they were cut out.
    soft = SOFT * wide / fw if wide > 1.1 * fw else 0
    films, picture, had = pictures(ffmpeg, job["base"], wide, high, "bgr24"), None, 0
    for n, files in enumerate(pictures(ffmpeg, job["layer"], wide, high, "bgra")):
        while had <= n * job["pace"] / fps + 1e-6:
            picture, had = next(films, picture), had + 1  # its last picture stays until the files are through
        done = over(picture, files, things, paths, min(many - 1, lead + n * 24 / fps), soft)
        if shown and shown[min(n, len(shown) - 1)] < 1:
            done = (done * shown[min(n, len(shown) - 1)] + 0.5).astype(np.uint8)
        out.stdin.write(done.tobytes())
        total += 1
        print(json.dumps({"laid": total}), file=sys.stderr, flush=True)
    films.close()
    out.stdin.close()
    if out.wait() or not total:
        raise SystemExit("The film could not be written.")
    said = []
    for thing, path, one in zip(things, paths, known):
        there = path["there"]
        far = np.hypot(path["rows"][there, 4], path["rows"][there, 5])
        said.append({"id": thing["id"], **({"moved": round(float(np.median(far)), 5), "most": round(float(far.max()), 5), "same": round(float(np.median([o[6] for o in one if o])), 3), "light": [round(float(v), 3) for v in np.median(path["light"][there], axis=0)]} if there.any() else {"moved": None, "most": None, "same": None, "light": None})})
    print(json.dumps({"pictures": total, **follows, "things": said}))


# From what a point says, 0 to 255, to the amount of light, 0 to 1, and back in finer steps. A layer of the app is laid over something as amounts of light,
# see draw() in public/composite/engine.js, or every shadow and every soft edge would be too dark.
TO_LIGHT = (lambda v: np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4))(np.arange(256) / 255).astype(np.float32)
FINE = 65535
TO_SHOWN = (lambda v: np.where(v <= 0.0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - 0.055) * 255 + 0.5)(np.arange(FINE + 1) / FINE).clip(0, 255).astype(np.uint8)


SOFT = 0.4
CELL = 24  # the way everything goes is worked out for every so many points and is even in between
STAYS = 0.02


def over(picture, files, things, paths, at, soft):
    """One picture of the film with the files over it. at: which picture of the drawing it is, also in between two of them. soft: how soft the film is."""
    high, wide = picture.shape[:2]
    alpha = files[..., 3]
    rows, columns = np.flatnonzero(alpha.any(1)), np.flatnonzero(alpha.any(0))
    if not len(rows):
        return picture
    lo, part = int(at), at - int(at)
    hi = min(len(paths[0]["there"]) - 1, lo + 1) if paths else lo
    # Only where they are, with room to go along.
    room = 8 + round(0.03 * wide)
    top, bottom, left, right = max(0, rows[0] - room), min(high, rows[-1] + 1 + room), max(0, columns[0] - room), min(wide, columns[-1] + 1 + room)
    h, w = bottom - top, right - left
    gy, gx = np.mgrid[top : bottom + CELL : CELL, left : right + CELL : CELL].astype(np.float64)
    # Whoever is nearest decides how it goes there. Within one file that is always the same way, so its shape stays as it is. What is far from all of them,
    # such as the viewer's own legs or the frame of their car, stays where it was drawn.
    total, dx, dy, colour = np.full_like(gx, STAYS), np.zeros_like(gx), np.zeros_like(gx), np.full((*gx.shape, 3), STAYS)
    grow = wide / WIDE  # the way it goes is told in points of the small picture
    for path, thing in zip(paths, things):
        if not (path["there"][lo] or path["there"][hi]):
            continue
        box = thing["at"][min(lo, len(thing["at"]) - 1)] or thing["at"][min(hi, len(thing["at"]) - 1)]
        if not box:
            continue
        x, y, a, b, u, v = path["rows"][lo] * (1 - part) + path["rows"][hi] * part
        shine = path["light"][lo] * (1 - part) + path["light"][hi] * part
        ox, oy = np.maximum(0, np.maximum(box[0] * wide - gx, gx - box[2] * wide)), np.maximum(0, np.maximum(box[1] * high - gy, gy - box[3] * high))
        px, py = (gx - x * wide) / grow, (gy - y * high) / grow
        near = np.exp(-(ox ** 2 + oy ** 2) / (0.12 * wide) ** 2)
        total += near
        dx += near * ((a * px - b * py) * grow + u * wide)
        dy += near * ((b * px + a * py) * grow + v * wide)
        colour += near[..., None] * shine
    even = lambda field: cv2.warpAffine(field.astype(np.float32), np.float32([[1 / CELL, 0, 0], [0, 1 / CELL, 0]]), (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    dx, dy, colour = even(dx / total), even(dy / total), even(colour / total[..., None])
    piece = files[top:bottom, left:right]
    covers = piece[..., 3:].astype(np.float32) / 255
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    own = cv2.remap(np.dstack([TO_LIGHT[piece[..., :3]] * covers, covers]), xs - dx, ys - dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
    if soft:
        own = cv2.GaussianBlur(own, (0, 0), soft)
    done = picture.copy()
    below = done[top:bottom, left:right]
    light = TO_LIGHT[below] * (1 - own[..., 3:]) + own[..., :3] * colour ** 2.2  # so much brighter as it is seen, in amounts of light
    done[top:bottom, left:right] = np.where(own[..., 3:] > 0, TO_SHOWN[(light.clip(0, 1) * FINE + 0.5).astype(np.uint16)], below)
    return done


if __name__ == "__main__":
    main()
