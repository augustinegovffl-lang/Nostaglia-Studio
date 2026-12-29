"""Films a small garden that was made up for the app, with somebody's eyes moving through it: once in plain colours, and once as how far away
everything is. The video model can follow either of them. It is what the three versions of the movement test are guided by, see
src/motion-test.js. Everything in here is ours: the garden, the ball, the bench, and Moss, who is only a rough figure.

Reads JSON on stdin:
    eyes     for every picture [right, up, forward, yaw, pitch, roll], in metres and degrees, as scripts/follow_camera.py measures them
    view     how much the eyes see from top to bottom, in degrees
    width, height, fps, ffmpeg
    body     whether the viewer's own legs and hand are there
    hands    {swing, wave}: the sheets with the drawn hands, 40 drawings in 8 columns
    rough, depth    where the films go, or null
    stills   [[picture, file]] of the rough film
"""
import json
import subprocess
import sys

import cv2
import numpy as np

job = json.load(sys.stdin)
W, H = job["width"], job["height"]
w, h = round(W * 0.5), round(H * 0.5)  # drawn smaller and made larger, because it is only a sketch
FOCUS = h / 2 / np.tan(np.radians(job.get("view", 75) / 2))
FAR, NEAR, GROUND = 40.0, 0.85, -0.25
x, y = np.meshgrid(np.arange(w, dtype=np.float32) + 0.5 - w / 2, np.arange(h, dtype=np.float32) + 0.5 - h / 2)
RAYS = np.stack([x / FOCUS, -y / FOCUS, np.ones_like(x)], -1).reshape(-1, 3)
SUN = np.float32([0.75, 0.5, -0.45]) / np.linalg.norm([0.75, 0.5, -0.45])
ease = lambda v: (lambda q: q * q * (3 - 2 * q))(float(np.clip(v, 0, 1)))  # noqa: E731


def noise(a, b, size):
    """Some value between 0 and 1 for every small square of a surface."""
    i, j = np.floor(a / size).astype(np.int64), np.floor(b / size).astype(np.int64)
    n = (i * 374761393 + j * 668265263) & 0x7FFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0x7FFFFFFF
    return ((n ^ (n >> 16)) & 1023).astype(np.float32) / 1023


class Picture:
    def __init__(self, eye, rays):
        self.eye, self.rays = eye, rays
        self.t = np.full(len(rays), FAR, np.float32)
        up = rays[:, 1] / np.linalg.norm(rays, axis=1)
        low, high = np.float32([132, 178, 232]), np.float32([234, 107, 80])  # the evening sky, as in the painting of the garden
        self.colour = low + (high - low) * np.clip(up / 0.6, 0, 1)[:, None]

    def put(self, at, t, normal, colour):
        """colour: one for all, or one for every point."""
        self.t[at] = t
        light = 0.42 + 0.58 * np.clip(normal @ SUN, 0, 1)
        self.colour[at] = colour * light[:, None] * np.float32([0.86, 0.96, 1.08])

    def spot(self, at, t):
        return self.eye + self.rays[at] * t[:, None]

    def flat(self, high, inside, colour):
        with np.errstate(divide="ignore", invalid="ignore"):
            t = (high - self.eye[1]) / self.rays[:, 1]
        at = np.nonzero((t > 0.05) & (t < self.t))[0]
        p = self.spot(at, t[at])
        keep = inside(p)
        at, p = at[keep], p[keep]
        self.put(at, t[at], np.tile(np.float32([0, 1, 0]), (len(at), 1)), colour(p))

    def egg(self, middle, size, colour, turn=0.0):
        """A ball that can be longer in some directions."""
        c, s = np.cos(turn), np.sin(turn)
        axes = np.float32([[c, 0, -s], [0, 1, 0], [s, 0, c]])
        size = np.float32(size)
        o = (self.eye - np.float32(middle)) @ axes.T / size
        d = self.rays @ axes.T / size
        a, b, q = (d * d).sum(1), d @ o, o @ o - 1
        deep = b * b - a * q
        at = np.nonzero(deep > 0)[0]
        t = (-b[at] - np.sqrt(deep[at])) / a[at]
        near = (t > 0.05) & (t < self.t[at])
        at, t = at[near], t[near]
        n = (o + d[at] * t[:, None]) / size
        n = (n / (np.linalg.norm(n, axis=1)[:, None] + 1e-9)) @ axes
        self.put(at, t, n, colour(self.spot(at, t)) if callable(colour) else np.float32(colour))

    def bone(self, a, b, thick, colour):
        """A round rod with round ends."""
        a, b = np.float32(a), np.float32(b)
        ba, oa = b - a, self.eye - a
        baba, bard, baoa = ba @ ba, self.rays @ ba, float(ba @ oa)
        dd = (self.rays * self.rays).sum(1)
        rdoa = self.rays @ oa
        k2, k1, k0 = baba * dd - bard * bard, baba * rdoa - baoa * bard, baba * (oa @ oa) - baoa * baoa - thick * thick * baba
        deep = k1 * k1 - k2 * k0
        at = np.nonzero((deep > 0) & (k2 > 1e-9))[0]
        t = (-k1[at] - np.sqrt(deep[at])) / k2[at]
        along = baoa + t * bard[at]
        near = (along > 0) & (along < baba) & (t > 0.05) & (t < self.t[at])
        at, t, along = at[near], t[near], along[near]
        n = (oa + self.rays[at] * t[:, None] - ba * (along / baba)[:, None]) / thick
        self.put(at, t, n, np.float32(colour))
        for end in (a, b):
            self.egg(end, [thick] * 3, colour)

    def box(self, low, high, colour):
        low, high = np.float32(low), np.float32(high)
        with np.errstate(divide="ignore", invalid="ignore"):
            one, two = (low - self.eye) / self.rays, (high - self.eye) / self.rays
        first, last = np.minimum(one, two), np.maximum(one, two)
        side = first.argmax(1)
        t = first.max(1)
        at = np.nonzero((t < last.min(1)) & (t > 0.05) & (t < self.t))[0]
        n = np.zeros((len(at), 3), np.float32)
        n[np.arange(len(at)), side[at]] = -np.sign(self.rays[at, side[at]])
        p = self.spot(at, t[at])
        self.put(at, t[at], n, colour(p) if callable(colour) else np.float32(colour))


# ---------- The garden (blue, green, red) ----------
wood = lambda p: np.float32([48, 74, 112]) * (0.72 + 0.28 * noise(p[:, 2], p[:, 0] * 0 + 1, 0.14))[:, None] * np.where(np.mod(p[:, 2], 0.14) < 0.008, 0.45, 1)[:, None]  # noqa: E731
grass = lambda p: np.float32([20, 46, 44]) * (0.62 + 0.5 * noise(p[:, 0], p[:, 2], 0.05) * 0.6 + 0.3 * noise(p[:, 0], p[:, 2], 0.4))[:, None]  # noqa: E731
stones = lambda p: np.float32([96, 104, 112]) * (0.6 + 0.4 * noise(p[:, 0] + 0.17 * np.floor(p[:, 1] / 0.22), p[:, 1], 0.34))[:, None]  # noqa: E731


def leaves(p):
    n = noise(p[:, 0], p[:, 2], 0.055)
    return np.float32([[30, 88, 190], [26, 120, 214], [34, 60, 150], [40, 150, 210]])[(n * 3.99).astype(int)] * (0.75 + 0.25 * noise(p[:, 2], p[:, 0], 0.03))[:, None]


BALL = np.float32([-0.96, GROUND + 0.2, 2.42])


def moss(p, t):
    """He stands in front of the viewer, and goes over to the bench while nobody looks at him."""
    walked = ease((t - 2.7) / 3.0)
    at = np.float32([0.42, GROUND, 2.35]) * (1 - walked) + np.float32([1.12, GROUND, 3.95]) * walked
    going = 0 < walked < 1
    eye = p.eye - at
    turn = np.arctan2(eye[0], eye[2])
    c, s = np.cos(turn), np.sin(turn)
    put = lambda a, b, d: at + np.float32([c * a + s * d, b, -s * a + c * d])  # noqa: E731
    step = 0.09 * np.sin(t * 11) if going else 0
    green, brown, orange, white, dark = [70, 150, 105], [50, 84, 132], [40, 118, 232], [238, 242, 245], [20, 24, 30]
    wool = lambda q: np.float32(green) * (0.72 + 0.4 * noise(q[:, 0] + q[:, 2], q[:, 1], 0.025))[:, None]  # noqa: E731
    for k in (-1, 1):
        p.bone(put(0.1 * k, 0.3, 0), put(0.1 * k, 0.06, step * k), 0.05, brown)
        p.egg(put(0.1 * k, 0.045, 0.05 + step * k), [0.075, 0.05, 0.12], brown, turn)
    p.egg(put(0, 0.46, 0), [0.25, 0.26, 0.22], wool, turn)
    p.egg(put(0, 0.9, 0), [0.29, 0.28, 0.26], wool, turn)
    p.egg(put(0, 0.67, 0.01), [0.24, 0.06, 0.22], orange, turn)
    p.bone(put(0.08, 0.64, 0.21), put(0.11, 0.42, 0.24), 0.045, orange)
    p.egg(put(0, 1.17, 0), [0.075, 0.06, 0.075], [60, 60, 222], turn)
    for k in (-1, 1):
        p.egg(put(0.2 * k, 1.17, 0), [0.06, 0.11, 0.035], brown, turn)
        p.egg(put(0.11 * k, 0.94, 0.215), [0.066, 0.078, 0.04], white, turn)
        p.egg(put(0.11 * k, 0.935, 0.25), [0.03, 0.035, 0.018], dark, turn)
        p.bone(put(0.17 * k, 1.045, 0.215), put(0.06 * k, 1.06 + 0.012, 0.25), 0.011, dark)
        p.bone(put(0.23 * k, 0.58, 0), put(0.32 * k, 0.32, 0.08), 0.05, green)
    p.egg(put(0, 0.855, 0.262), [0.04, 0.028, 0.03], [92, 122, 210], turn)
    p.bone(put(-0.05, 0.775, 0.235), put(0.05, 0.775, 0.235), 0.01, dark)
    hold = put(0.33, 0.2, 0.1)
    p.box(hold - np.float32([0.05, 0.09, 0.05]), hold + np.float32([0.05, 0.07, 0.05]), [110, 205, 255])
    p.box(hold + np.float32([-0.06, 0.07, -0.06]), hold + np.float32([0.06, 0.1, 0.06]), dark)


def garden(p):
    p.flat(GROUND, lambda q: np.abs(q[:, 0]) < 30, grass)
    p.box([-3, -0.6, -2], [3, 0, 0.92], wood)
    p.egg([-0.95, GROUND, 1.95], [0.95, 0.075, 0.82], leaves)
    p.egg([0.9, GROUND, 6.2], [1.3, 0.12, 0.7], leaves)
    p.box([-9, GROUND, 8.2], [9, 1.25, 8.7], stones)
    p.box([-2.3, GROUND, 6.9], [-2.05, 3.6, 7.15], [40, 56, 74])  # a tree
    p.egg([-2.2, 3.9, 7], [1.7, 1.2, 1.5], leaves)
    p.box([4.6, GROUND, 6.6], [4.9, 3.6, 6.9], [40, 56, 74])
    p.egg([4.7, 3.7, 6.8], [1.6, 1.1, 1.4], leaves)
    for low in (0.18, 0.5):  # the bench
        p.box([1.5, low, 4.35 + (low > 0.4) * 0.3], [3.1, low + 0.07 + (low > 0.4) * 0.12, 4.75 + (low > 0.4) * 0.05], [44, 78, 128])
    for k in (1.6, 2.92):
        p.box([k, GROUND, 4.4], [k + 0.08, 0.6, 4.75], [30, 48, 78])
    p.egg(BALL, [0.2] * 3, lambda q: np.where((np.abs(q[:, 1] - BALL[1]) < 0.045)[:, None], np.float32([232, 236, 240]), np.float32([44, 40, 196])))


# ---------- The viewer's own body ----------
# Where the feet go: [from, to, foot, place]. The moments are those that can be seen in the stills of the reference video.
STEPS = [
    (1.95, 2.3, 0, [-0.42, 0, 0.72]), (2.32, 2.67, 1, [-0.72, GROUND + 0.07, 1.78]), (2.95, 3.33, 0, [-1.16, GROUND + 0.07, 1.8]),
    (4.72, 5.07, 1, [-0.9, BALL[1] + 0.19, 2.3]), (6.7, 7.1, 1, [-0.72, GROUND + 0.05, 1.86]),
]


def feet(t):
    at = [np.float32([-0.13, 0, 0.04]), np.float32([0.13, 0, 0.04])]
    for a, b, k, place in STEPS:
        if t > a:
            q = ease((t - a) / (b - a))
            at[k] = at[k] * (1 - q) + np.float32(place) * q + np.float32([0, 0.16 * np.sin(np.pi * q), 0])
    return at


def body(p, t, facing):
    c, s = np.cos(facing), np.sin(facing)
    right, ahead = np.float32([c, 0, -s]), np.float32([s, 0, c])
    jeans, shoe = [74, 50, 38], [34, 32, 34]
    for k, foot in zip((-1, 1), feet(t)):
        hip = p.eye - np.float32([0, 0.72, 0]) + right * 0.11 * k - ahead * 0.14
        ankle = foot + np.float32([0, 0.1, 0])
        way = ankle - hip
        long = min(float(np.linalg.norm(way)), 0.899)
        bend = np.sqrt(max(0.0, 0.45**2 - (long / 2) ** 2))
        out = ahead - way * (ahead @ way) / (way @ way + 1e-9)
        knee = (hip + ankle) / 2 + out / (np.linalg.norm(out) + 1e-9) * bend
        p.bone(hip, knee, 0.072, jeans)
        p.bone(knee, ankle, 0.05, jeans)
        p.egg(foot + ahead * 0.07 + np.float32([0, 0.045, 0]), [0.052, 0.05, 0.145], shoe, facing)
        p.egg(foot + ahead * 0.07 + np.float32([0, 0.008, 0]), [0.056, 0.02, 0.15], [225, 228, 230], facing)


sheets = {k: cv2.imread(f, cv2.IMREAD_UNCHANGED) for k, f in (job.get("hands") or {}).items()} if job.get("body") else {}


def hand(t):
    """Which drawing of which hand is there, and whether it is the left one."""
    if 1.9 <= t <= 3.5:
        return "swing", int((t - 1.9) / 1.3 * 40) % 40, False
    if t >= 7.45:
        return "wave", min(13, int((t - 7.45) / 0.45 * 13)), True
    return None


def lay(image, away, t):
    shown = hand(t)
    if not shown or sheets.get(shown[0]) is None:
        return image, away
    sheet = sheets[shown[0]]
    r, c = divmod(shown[1], 8)
    drawing = cv2.resize(sheet[r * 384 : r * 384 + 384, c * 216 : c * 216 + 216], (W, H), interpolation=cv2.INTER_CUBIC)
    if shown[2]:
        drawing = drawing[:, ::-1]
    cover = drawing[..., 3:].astype(np.float32) / 255
    return image * (1 - cover) + drawing[..., :3].astype(np.float32) * 0.82 * cover, np.where(cover[..., 0] > 0.5, 0.6, away)


def writer(target):
    return target and subprocess.Popen(
        [job["ffmpeg"], "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(job["fps"]), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-crf", "12", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_range", "tv", "-movflags", "+faststart", target],
        stdin=subprocess.PIPE,
    )


films = [writer(job.get("rough")), writer(job.get("depth"))]
wanted = dict(job.get("stills", []))
facing = 0.0
for n, (sideways, up, forward, yaw, pitch, roll) in enumerate(job["eyes"]):
    t = n / job["fps"]
    a, b, c = np.radians([yaw, pitch, roll])
    facing += (float(np.clip(a, -0.7, 0.35)) - facing) * 0.12  # the body follows the head, and not all the way
    if not any(films) and n not in wanted:
        continue
    ahead = np.float32([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)])
    right = np.float32([np.cos(a), 0, -np.sin(a)])
    above = np.cross(ahead, right)
    right, above = right * np.cos(c) - above * np.sin(c), above * np.cos(c) + right * np.sin(c)
    p = Picture(np.float32([sideways, 1.6 + up, forward]), RAYS @ np.stack([right, above, ahead]))
    garden(p)
    moss(p, t)
    if job.get("body"):
        body(p, t, facing)
    image = cv2.resize(np.clip(p.colour, 0, 255).reshape(h, w, 3), (W, H), interpolation=cv2.INTER_CUBIC)
    away = cv2.resize(p.t.reshape(h, w), (W, H), interpolation=cv2.INTER_LINEAR)
    image, away = lay(image, away, t)
    image = np.clip(image, 0, 255).astype(np.uint8)
    if n in wanted:
        cv2.imwrite(wanted[n], image)
    if films[0]:
        films[0].stdin.write(image.tobytes())
    if films[1]:
        # Near is light and far is dark, evenly in one divided by the distance, as in the films that the add-on has learned from.
        films[1].stdin.write(cv2.cvtColor(np.clip(255 * NEAR / np.maximum(away, NEAR), 0, 255).astype(np.uint8), cv2.COLOR_GRAY2BGR).tobytes())
for film in filter(None, films):
    film.stdin.close()
    if film.wait():
        sys.exit("the film could not be written")
print(json.dumps({"pictures": len(job["eyes"])}))
