"""Draws a small film with a camera whose way is known: ground, boards that stand on it and a far backdrop, all of them only coloured noise.
python3 moving-film.py '{"kind": "walk", "out": "film.rgb", "seconds": 2.5, "fps": 24, "width": 270, "height": 480, "view": 60}'
kind: walk goes ahead with steps, turn looks from the left to the right, still never moves while something drives by, cut is a walk and then another
place. Writes raw rgb pictures, and says where the eyes were in each of them: metres to the side, up and ahead, degrees right, up and rolled."""
import json
import os
import sys

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
import cv2  # noqa: E402
import numpy as np  # noqa: E402

job = json.loads(sys.argv[1])
KIND, W, H, FPS = job["kind"], job["width"], job["height"], job["fps"]
COUNT = round(job["seconds"] * FPS)
FOCAL = H / 2 / np.tan(np.radians(job.get("view", 60) / 2))
EYE = 1.6
rng = np.random.default_rng(job.get("seed", 4))


def noise(w, h, colour, fine=2):
    """Spots of many sizes, so that there is something to hold on to from close by and from far away."""
    out = np.zeros((h, w, 3), np.float32)
    for size in (4, 9, 20, 45, 110, 256):
        if size * fine < max(w, h) * 2:
            out += cv2.resize(rng.normal(0, 1, (size, size, 1)).astype(np.float32) * [1, 0.9, 0.8] + rng.normal(0, 0.35, (size, size, 3)), (w, h), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    return np.clip(np.array(colour, np.float32) + out * 24, 0, 255)


def boards(shift):
    """Middle to the side, above and ahead, half its width and height, turned by degrees, and what is on it."""
    places = [(-2.2, 0.9, 6, 1.5, 0.9, 30), (2.3, 0.8, 5, 1.1, 0.8, -30), (0.5, 1.4, 14, 3, 1.4, 5), (-4.6, 1.7, 11, 2.2, 1.7, 45), (4.6, 1.5, 9.5, 2, 1.5, -40), (1.3, 0.3, 3.4, 0.3, 0.3, -15), (-1.2, 0.25, 4, 0.25, 0.25, 20)]
    return [((x + shift, y, z), w, h, a, noise(int(160 * w) + 40, int(160 * h) + 40, rng.uniform(60, 200, 3))) for x, y, z, w, h, a in places]


GROUND, FAR = noise(1024, 1024, (120, 80, 70)), noise(1024, 512, (150, 110, 120))
WORLDS = [boards(0), boards(0.7)]
CART = noise(320, 160, (60, 160, 190))
SMALL = [GROUND]
for _ in range(5):
    SMALL.append(cv2.pyrDown(SMALL[-1]))


def eyes(i):
    t = i / FPS
    k = t / job["seconds"]
    x = y = z = yaw = roll = 0.0
    pitch = -5.0
    if KIND in ("walk", "cut"):
        if KIND == "cut" and i >= COUNT // 2:
            t -= COUNT // 2 / FPS
        z = 1.3 * t
        step = z / 0.72 * np.pi
        y, x, roll, pitch = -0.022 * abs(np.sin(step)), 0.014 * np.sin(step), 0.35 * np.sin(step), pitch + 0.25 * np.cos(2 * step)
    if KIND == "turn":
        yaw = -11 + 22 * k * k * (3 - 2 * k)
    return [x, y, z, yaw, pitch, roll]


def turned(e):
    a, b, c = np.radians(-e[3]), np.radians(e[4]), np.radians(-e[5])
    ry = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
    rx = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]])
    rz = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return ry @ rx @ rz  # to the right, up, and towards whoever looks


X, Y = np.meshgrid(np.arange(W) + 0.5 - W / 2, np.arange(H) + 0.5 - H / 2)


def look(img, u, v):
    """The picture at places from 0 to 1, going back and forth beyond its edges."""
    back = [1 - abs(1 - np.mod(p, 2)) for p in (u, v)]
    return cv2.remap(img, (back[0] * (img.shape[1] - 1)).astype(np.float32), (back[1] * (img.shape[0] - 1)).astype(np.float32), cv2.INTER_LINEAR)


def draw(i):
    e = eyes(i)
    r, o = turned(e), np.array([e[0], EYE + e[1], -e[2]])
    d = np.stack([X / FOCAL, -Y / FOCAL, -np.ones_like(X)], -1) @ r.T
    img = look(FAR, np.arctan2(d[..., 0], -d[..., 2]) / 1.2 + 0.5, 0.6 - np.arctan2(d[..., 1], np.hypot(d[..., 0], d[..., 2])) / 1.4)
    with np.errstate(divide="ignore", invalid="ignore"):
        t = np.nan_to_num(-o[1] / d[..., 1])
    seen = (t > 0.05) & (t < 60)
    at = o + d * t[..., None]
    level = np.clip(np.log2(np.maximum(t / FOCAL * 1024 / 4 * 1.5, 1)), 0, len(SMALL) - 1)
    ground = np.zeros_like(img)
    for n, small in enumerate(SMALL):
        ground += np.clip(1 - abs(level - n), 0, 1)[..., None] * look(small, at[..., 0] / 4 + 0.5, at[..., 2] / 4)
    img[seen] = ground[seen]
    near = np.where(seen, t, 400.0)
    things = WORLDS[1 if KIND == "cut" and i >= COUNT // 2 else 0]
    if KIND == "still":
        things = things + [((-3.4 + 2.8 * i / FPS, 0.6, 4.2), 1.1, 0.6, 0, CART)]
    for middle, half, tall, turn, tex in things:
        a = np.radians(turn)
        right, up, m = np.array([np.cos(a), 0, np.sin(a)]), np.array([0, 1.0, 0]), np.array([middle[0], middle[1], -middle[2]])
        with np.errstate(divide="ignore", invalid="ignore"):
            t = np.nan_to_num(((m - o) @ np.cross(right, up)) / (d @ np.cross(right, up)))
        p = o + d * t[..., None] - m
        u, v = p @ right / half, p @ up / tall
        seen = (t > 0.05) & (t < near) & (abs(u) < 1) & (abs(v) < 1)
        if seen.any():
            img[seen] = look(tex, u / 2 + 0.5, 0.5 - v / 2)[seen]
            near[seen] = t[seen]
    return np.clip(img + rng.normal(0, 2, (H, W, 1)), 0, 255).astype(np.uint8)


with open(job["out"], "wb") as f:
    for i in range(COUNT):
        f.write(draw(i).tobytes())
print(json.dumps({"eyes": [eyes(i) for i in range(COUNT)]}))
