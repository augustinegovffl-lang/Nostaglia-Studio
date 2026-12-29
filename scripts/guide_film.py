"""Moves the eyes of somebody through one single picture, and films that: once as a rough film, and once as a film of how far away
everything is. The video model can follow either of them, picture by picture. Nothing here is an AI.

The picture becomes a simple place: the ground, a back wall that stands far away, and one figure that stands upright. So when somebody walks
forward, the ground runs past, the figure grows and the hills hardly do, as in the real world. What this doesn't know: rooms, stairs, and
whatever else stands between the figure and the back.

Reads JSON on stdin:
    picture  the first picture of the clip
    width, height, fps
    eyes     for every picture of the film [forward, yaw, pitch, up, roll]: how much of the way to the figure is walked, 0 to 1, how far the
             head is turned to the right and down, in degrees, how much higher the eyes are, in metres, and how far the head is tilted
    horizon  where the horizon is, as a share of the height
    figure   [x, y, w, h] around the one who stands there, as shares, or null when nobody does
    hand     {sheet, wide, high, rows, columns, frames: the number of the drawing for every picture, or null, x, y: how far it is moved, in
             shares of the width} for the viewer's own hand, or null
    ffmpeg
    rough, depth    where the films go, or null
    moments  [[picture, file]]: single pictures of the rough film
and prints JSON: {"outside": for every moment how much of it the first picture doesn't show, 0 to 1, "most": the same for the whole film,
    "alone": whether the figure could be cut out}
"""
import json
import subprocess
import sys

import cv2
import numpy as np

job = json.load(sys.stdin)
W, H = job["width"], job["height"]
EYE, TALL, NEAR = 1.6, 1.65, 0.55  # metres: how high the eyes are, how tall a figure is without feet in the picture, what is quite white
FOCUS = H / 2 / np.tan(np.radians(65 / 2))
picture = cv2.imread(job["picture"])
if picture is None:
    sys.exit("the picture could not be read")
scale = max(W / picture.shape[1], H / picture.shape[0])
picture = cv2.resize(picture, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
top, left = (picture.shape[0] - H) // 2, (picture.shape[1] - W) // 2
picture = picture[max(0, top):max(0, top) + H, max(0, left):max(0, left) + W]
picture = cv2.resize(picture, (W, H)) if picture.shape[:2] != (H, W) else picture.copy()
line = float(np.clip(job.get("horizon", 0.45), 0.1, 0.9)) * H


def cut_out(box):
    """The figure without what is behind it, or None when the two can't be told apart."""
    k = 4
    small = cv2.resize(picture, (W // k, H // k), interpolation=cv2.INTER_AREA)
    x, y, w, h = (int(round(v)) for v in (box[0] * W / k, box[1] * H / k, box[2] * W / k, box[3] * H / k))
    x, y = max(1, x), max(1, y)
    w, h = min(w, W // k - x - 1), min(h, H // k - y - 1)
    if w < 6 or h < 6:
        return None
    mask = np.zeros(small.shape[:2], np.uint8)
    try:
        cv2.setRNGSeed(1)
        cv2.grabCut(small, mask, (x, y, w, h), np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_RECT)
    except cv2.error:
        return None
    alone = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    alone = cv2.morphologyEx(alone, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    count, parts, stats, _ = cv2.connectedComponentsWithStats(alone)
    if count < 2:
        return None
    alone = (parts == 1 + int(stats[1:, 4].argmax())).astype(np.uint8)
    if not 0.12 < alone.sum() / (w * h) < 0.96:
        return None
    return cv2.GaussianBlur(cv2.resize(alone.astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR), (0, 0), 1.5)


box = job.get("figure")
alone = cut_out(box) if box else None
behind = picture
far = 6.0  # metres to where somebody would stand
middle = W / 2
if box:
    feet, head = (box[1] + box[3]) * H, box[1] * H
    middle = (box[0] + box[2] / 2) * W
    known = [TALL * FOCUS / max(1, feet - head)]
    if feet > line + 0.04 * H and feet < 0.97 * H:
        known.append(EYE * FOCUS / (feet - line))
    far = float(np.clip(min(known), 1.0, 40))
if alone is not None:
    k = 4
    hole = cv2.dilate((cv2.resize(alone, (W // k, H // k)) > 0.05).astype(np.uint8), np.ones((5, 5), np.uint8))
    filled = cv2.resize(cv2.inpaint(cv2.resize(picture, (W // k, H // k), interpolation=cv2.INTER_AREA), hole, 5, cv2.INPAINT_TELEA), (W, H), interpolation=cv2.INTER_CUBIC)
    soft = cv2.GaussianBlur(cv2.resize(hole.astype(np.float32), (W, H)), (0, 0), 3)[..., None]
    behind = (picture * (1 - soft) + filled * soft).astype(np.uint8)
BACK = max(18.0, far * 4)
aside = (middle - W / 2) / FOCUS * far

columns, rows = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
rays = np.stack([(columns - W / 2) / FOCUS, (rows - line) / FOCUS, np.ones_like(rows)], axis=-1)


def turned(yaw, pitch, roll):
    a, b, c = np.radians([yaw, -pitch, roll])
    right = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
    down = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]])
    tilt = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return (right @ down @ tilt).astype(np.float32)


def look(forward, yaw, pitch, up, roll):
    """What the eyes see: the picture, how far everything is, and how much of it was never in the first picture."""
    turn = turned(yaw, pitch, roll)
    here = np.array([aside * forward, -up, far * forward], np.float32)
    ray = rays @ turn.T
    ahead = turn[:, 2]  # where the eyes look
    x, y, z = ray[..., 0], ray[..., 1], np.maximum(ray[..., 2], 1e-3)
    back = (BACK - here[2]) / z
    with np.errstate(divide="ignore"):
        ground = np.where(y > 1e-4, (EYE - here[1]) / np.maximum(y, 1e-4), np.inf)
    reach = np.minimum(back, ground).astype(np.float32)

    def seen(t):
        place = here + ray * t[..., None]
        deep = np.maximum(place[..., 2], 0.05)
        return (place[..., 0] / deep * FOCUS + W / 2).astype(np.float32), (place[..., 1] / deep * FOCUS + line).astype(np.float32)

    u, v = seen(reach)
    image = cv2.remap(behind, u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)
    outside = (u < -1) | (u > W) | (v < -1) | (v > H)
    away = reach * (ray @ ahead)
    if alone is not None and far - here[2] > 0.15:
        t = ((far - here[2]) / z).astype(np.float32)
        u, v = seen(t)
        shape = cv2.remap(alone, u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        image = (image * (1 - shape[..., None]) + cv2.remap(picture, u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) * shape[..., None]).astype(np.uint8)
        # A body is round, so its edges are a little further away than its middle.
        round_ = 0.12 * (1 - cv2.GaussianBlur(shape, (0, 0), W / 40))
        away = np.where(shape > 0.5, t * (ray @ ahead) + round_, away)
        outside &= shape < 0.5
    return image, away, outside


hand = job.get("hand")
drawings = []
if hand:
    sheet = cv2.imread(hand["sheet"], cv2.IMREAD_UNCHANGED)
    if sheet is None:
        sys.exit("the hand could not be read")
    drawings = [sheet[r * hand["high"]:(r + 1) * hand["high"], c * hand["wide"]:(c + 1) * hand["wide"]] for r in range(hand["rows"]) for c in range(hand["columns"])]
# As light as the picture it is laid on.
light = float(np.clip(cv2.cvtColor(picture, cv2.COLOR_BGR2GRAY).mean() / 118, 0.45, 1.15))


def lay(image, away, at):
    number = hand["frames"][at] if hand and at < len(hand["frames"]) else None
    if number is None:
        return image, away
    drawing = cv2.warpAffine(drawings[number], np.float32([[W / hand["wide"], 0, hand.get("x", 0) * W], [0, H / hand["high"], hand.get("y", 0) * W]]), (W, H), flags=cv2.INTER_CUBIC)
    cover = drawing[..., 3:].astype(np.float32) / 255
    image = (image * (1 - cover) + np.clip(drawing[..., :3] * light, 0, 255) * cover).astype(np.uint8)
    return image, np.where(cover[..., 0] > 0.5, 0.6 - 0.12 * cv2.GaussianBlur(cover[..., 0], (0, 0), W / 60), away)


def writer(target):
    if not target:
        return None
    return subprocess.Popen(
        [job["ffmpeg"], "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(job["fps"]), "-i", "-", "-c:v", "libx264", "-crf", "12", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", target],
        stdin=subprocess.PIPE,
    )


films = [writer(job.get("rough")), writer(job.get("depth"))]
wanted = dict(job.get("moments", []))
missing, most = {}, 0.0
for at, eyes in enumerate(job["eyes"]):
    if not any(films) and at not in wanted:
        continue
    image, away, outside = look(*eyes)
    image, away = lay(image, away, at)
    most = max(most, float(outside.mean()))
    if at in wanted:
        cv2.imwrite(wanted[at], image)
        missing[at] = round(float(outside.mean()), 3)
    if films[0]:
        films[0].stdin.write(image.tobytes())
    if films[1]:
        # Near is light and far is dark, evenly in one divided by the distance, as in the films that the add-on has learned from.
        grey = np.clip(255 * NEAR / np.maximum(away, NEAR), 0, 255).astype(np.uint8)
        films[1].stdin.write(cv2.cvtColor(grey, cv2.COLOR_GRAY2BGR).tobytes())
for film in filter(None, films):
    film.stdin.close()
    if film.wait():
        sys.exit("the film could not be written")
print(json.dumps({"outside": missing, "most": round(most, 3), "alone": alone is not None}))
