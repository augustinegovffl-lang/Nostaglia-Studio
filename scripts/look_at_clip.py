"""Looks through a finished clip: who is in it, whether that is still the same character, and whether the place stays the same.

Reads JSON on stdin:
    frames  the pictures of the clip in their order, all of one size
    hero    a picture of the same size that shows the character as it should look
    model   the face finder
    last    if given, a picture of how the clip should end
    ends    if given, the picture that the clip was filmed towards. Then the camera may move a little, and the character may also look as
            in this one, because somebody has seen it before anything was filmed
    walks   true when the camera goes from one view to quite another one in it
    second  how many of the pictures are one second
    without if given, a picture from just before the character got what is in its arms at the beginning of the clip
    covered true when only the face and the headwear can be compared, because the clothes are new or something is held in front of them
    dressed if given, a picture of the same place that shows the character with the right clothes
    chest   false when something is held in front of the chest, so that of the clothes only the lower legs can be compared
    still   true when the frames are one moment, painted in two ways, so that the character stands on the same spot in all of them
and prints JSON:
    hero    the face in the picture of the character, or null
    frames  for every picture: {"faces": [...], "place": how much the place is still that of the first picture, 0 to 1,
            "step": the same for the picture just before, "moves": how much changes since that one where the most changes, in levels,
            "there": with last, how much the new thing in it is there already, 0 to 1. Without anything new in the arms of the
            character there is no "there", "shows": how much of that thing can be seen anywhere, 0 as long as it could also be the
            character itself, "kept": with without, how much of what the character holds is still there, 1 for all of it,
            "end": with ends, how much it looks like that picture, "patch": when the camera doesn't walk, how large the largest patch is,
            in tiles, that looks neither like the first picture nor like the last one for a whole second. That is when a door or a car
            turns into something else for a while}
A face is {"x", "y", "w", "h"} as shares of the picture, "sure" (0 to 1), and how far it is from the character: "skin" for the face
alone, "other" for face, headwear and clothes together. The same character stays below 1.1, somebody else is above 1.2.
With dressed, "wears" is how far the clothes are from the right ones: below 1 for the same, and above for others.
"""
import json
import sys

import cv2
import numpy as np

job = json.load(sys.stdin)
SURE = 0.7


def read(path, size=None):
    image = cv2.imread(path)
    if image is None:
        sys.exit("a picture of the clip could not be read")
    return image if size is None or image.shape[1::-1] == size else cv2.resize(image, size, interpolation=cv2.INTER_AREA)


frames = [read(p) for p in job["frames"]]
height, width = frames[0].shape[:2]
finder = cv2.FaceDetectorYN.create(job["model"], "", (width, height), SURE)


# A part of the picture that is found from the face, or null when it is mostly outside.
def part(image, face, left, top, right, bottom):
    x, y, w, h = face[:4]
    cut = image[max(0, int(y + top * h)):max(0, int(y + bottom * h)), max(0, int(x + left * w)):max(0, int(x + right * w))]
    return cv2.cvtColor(cut, cv2.COLOR_BGR2LAB) if cut.size >= 300 else None


# Which colours it has, wherever they are in it. How light it is doesn't count.
def colours(image, face, *where):
    cut = part(image, face, *where)
    if cut is None:
        return None
    hist = cv2.calcHist([cut], [1, 2], None, [24, 24], [90, 190, 90, 190])
    return cv2.normalize(cv2.GaussianBlur(hist, (3, 3), 0), None, 1, 0, cv2.NORM_L1)


# The same with how light they are. In a sunset the red of a can is the red of a nose, only darker.
SHADES = [0, 256, 90, 190, 90, 190]


def shades(image, face, *where):
    cut = part(image, face, *where)
    if cut is None:
        return None
    layers = np.array([cv2.GaussianBlur(layer, (3, 3), 0) for layer in cv2.calcHist([cut], [0, 1, 2], None, [12, 24, 24], SHADES)])
    around = layers.copy()
    around[1:] += layers[:-1] / 2
    around[:-1] += layers[1:] / 2
    return around / around.sum()


FACE = (0.05, 0.25, 0.95, 1)


def looks(image, face):
    return [colours(image, face, *FACE), colours(image, face, -0.1, -0.45, 1.1, 0.05), colours(image, face, -0.35, 1.15, 1.35, 2.1)]


# What is worn on the chest and on the legs, each only when at least half of it is in the picture.
CHEST, LEGS, LOWER = (0.1, 1.25, 0.9, 2.1), (0, 2.4, 1, 3.4), (0, 3, 1, 4)


def clothes(image, face):
    parts = (CHEST, LEGS) if job.get("chest", True) else (None, LOWER)
    return [colours(image, face, *p) if p and face[1] + (p[1] + p[3]) / 2 * face[3] < height else None for p in parts]


# The finder was made for photos. The face of a cartoon character is often only found in a smaller picture, so when there is none, it looks
# at smaller ones too.
SMALLER = [cv2.FaceDetectorYN.create(job["model"], "", (round(width * k), round(height * k)), SURE) for k in (0.94, 0.65)]


def find(image):
    faces = finder.detect(image)[1]
    if faces is not None:
        return [[float(v) for v in f] for f in faces]
    for small in SMALLER:
        w, h = small.getInputSize()
        faces = small.detect(cv2.resize(image, (w, h), interpolation=cv2.INTER_AREA))[1]
        if faces is not None:
            return [[float(v) * width / w for v in f[:14]] + [float(f[14])] for f in faces]
    return []


# The one that the picture is about. A fist or a wheel may be larger than the face, but the finder is never as sure about it.
def biggest(faces):
    return max(faces, key=lambda f: f[2] * f[3] * f[14] ** 4, default=None)


def box(face):
    x, y, w, h = face[:4]
    return {"x": round(x / width, 4), "y": round(y / height, 4), "w": round(w / width, 4), "h": round(h / height, 4), "sure": round(face[14], 2)}


hero = read(job["hero"], (width, height))
aim = read(job["ends"], (width, height)) if job.get("ends") else None
star = biggest(find(hero))
own = [looks(image, face) for image, face in ((hero, star), (aim, biggest(find(aim)) if aim is not None else None)) if face] if star else []
right = spot = None
if job.get("dressed"):
    dressed = read(job["dressed"], (width, height))
    face = biggest(find(dressed))
    right = [clothes(dressed, face)] if face else None
    # The same face can be found a little smaller, for example above a can, and then the legs would be looked for too high up.
    spot = face if job.get("still") else None


# How far a face alone is from another one, and everything around it with it.
def how_far(one, other):
    far = [cv2.compareHist(a, b, cv2.HISTCMP_BHATTACHARYYA) if a is not None and b is not None else None for a, b in zip(one, other)]
    # What lies outside the picture or behind something says nothing, so the rest counts for it.
    known = [(d, share) for d, share in zip(far, (1, 1, 0 if job.get("covered") else 0.5)) if d is not None]
    return None if far[0] is None else (round(far[0], 3), round(sum(d * s for d, s in known) / sum(s for _, s in known) * 2.5, 3))


def about(image, face):
    out = box(face)
    here = looks(image, face) if own else None
    nearest = min((f for f in (how_far(o, here) for o in own) if f), key=lambda f: f[1], default=None)
    if nearest:
        out["skin"], out["other"] = nearest
    if right:
        # Legs are seen from all sides when somebody walks, so they differ more than a chest does.
        far = [cv2.compareHist(a, b, cv2.HISTCMP_BHATTACHARYYA) / most for a, b, most in zip(right[0], clothes(image, spot or face), (0.36, 0.58)) if a is not None and b is not None]
        if far:
            out["wears"] = round(max(far), 3)
    return out


# The place is looked at in small tiles of the upper part, where the sky and the horizon are. Each may move a little, as when the
# camera sways, and those that the character covers are outvoted by the others.
ROWS, COLUMNS, UPPER = 10, 6, 6
small = [cv2.cvtColor(cv2.resize(f, (144, 256), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.float32) for f in frames]
MOST = small[0].size // 100


def moves(before, image):
    return round(float(np.partition(np.abs(image - before).ravel(), -MOST)[-MOST:].mean()), 1)


def same_place(before, image):
    high, wide, reach = 256 // ROWS, 144 // COLUMNS, 9
    values = []
    for row in range(UPPER):
        for column in range(COLUMNS):
            top, left = row * high, column * wide
            tile = before[top:top + high, left:left + wide]
            if tile.std() < 2:  # an even piece of sky looks like any other
                continue
            around = image[max(0, top - reach):top + high + reach, max(0, left - reach):left + wide + reach]
            values.append(float(cv2.matchTemplate(around, tile, cv2.TM_CCOEFF_NORMED).max()))
    return round(float(np.median(values)), 3) if values else None


# A picture from a little closer, or from further away.
def enlarged(image, zoom):
    high, wide = image.shape[:2]
    return cv2.warpAffine(image, np.float32([[zoom, 0, (1 - zoom) * wide / 2], [0, zoom, (1 - zoom) * high / 2]]), (wide, high), borderMode=cv2.BORDER_REPLICATE)


# The same place, also when the camera has moved a little between the two.
def same_view(before, image, zooms):
    found = []
    for zoom in zooms:
        found.append(same_place(before if zoom == 1 else enlarged(before, zoom), image))
        if found[-1] is None or found[-1] >= 0.9:
            return found[-1]
    return max(found)


# Which tiles look neither like the first picture nor like the one at the end, on a picture of 288 x 512. A camera that creeps closer is
# undone first. What is around the character moves, so it is left out.
TILE, SIDE = 32, 8
CREEPS = (1, 1.035, 1.07)


def shrunk(image):
    return cv2.cvtColor(cv2.resize(image, (288, 512), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2LAB).astype(np.float32)


def alike(before, image):
    out = np.zeros((512 // TILE, 288 // TILE))
    for row, column in np.ndindex(out.shape):
        top, left = row * TILE, column * TILE
        tile, here = (x[top:top + TILE, left:left + TILE] for x in (before, image))
        if tile[..., 0].std() < 4 and here[..., 0].std() < 4:  # nothing but a colour
            out[row, column] = 1 - np.abs(tile.mean((0, 1)) - here.mean((0, 1))).max() / 40
        elif tile[..., 0].std() >= 1.5:
            around = image[max(0, top - SIDE):top + TILE + SIDE, max(0, left - SIDE):left + TILE + SIDE]
            _, much, _, (x, y) = cv2.minMaxLoc(cv2.matchTemplate(around, tile, cv2.TM_CCOEFF_NORMED))
            off = np.abs(around[y:y + TILE, x:x + TILE].mean((0, 1)) - tile.mean((0, 1))).max()
            out[row, column] = min(much, 1 - off / 60)
    return out


def patches(faces, ending):
    known = [enlarged(shrunk(frames[0]), z) for z in CREEPS] + [enlarged(shrunk(ending), 1 / z) for z in CREEPS]
    strange = np.array([np.max([alike(k, now) for k in known], axis=0) < 0.4 for now in map(shrunk, frames)])
    for i in range(len(frames)):
        for x, y, w, h in ((v / width * 288 for v in f[:4]) for f in [faces[0], faces[-1], *faces[max(0, i - 3):i + 4]] if f):
            strange[i, max(0, int((y - 0.8 * h) / TILE)):int(np.ceil((y + 2.2 * h) / TILE)), max(0, int((x - 1.2 * w) / TILE)):int(np.ceil((x + 2.2 * w) / TILE))] = False
    long, second = np.zeros_like(strange), int(job.get("second", 6))
    for i in range(len(frames) - second + 1):
        long[i:i + second] |= strange[i:i + second].all(axis=0)
    return [int(max((s[4] for s in cv2.connectedComponentsWithStats(now.astype(np.uint8), connectivity=4)[2][1:]), default=0)) for now in long]


# How much of what the character holds in front of itself is new. Without a face nobody knows where that is.
def in_arms(new, faces):
    if not faces:
        return 1
    x, y, w, h = biggest(faces)[:4]
    high, wide = new.shape
    arms = new[int((y + 1.1 * h) / height * high):int((y + 2.9 * h) / height * high), max(0, int((x - 0.6 * w) / width * wide)):int((x + 1.6 * w) / width * wide)]
    return arms.mean() if arms.size else 1


def soft(image, much):
    return cv2.GaussianBlur(cv2.resize(image, (144, 256), interpolation=cv2.INTER_AREA), (0, 0), much).astype(np.int16)


# Only real colours tell a thing from everything else. Grey, black and white are everywhere.
steps = 90 + (np.arange(24) + 0.5) * 100 / 24 - 128
COLOURED = np.hypot(steps[:, None], steps[None, :]) > 18


# The colours of the thing that somebody has in the second picture and did not have in the first: those that are new in front of the chest,
# without the skin of the hands that hold it. For every colour, how much of it is the thing, 0 to 1.
def thing(before, after):
    faces = [biggest(find(image)) for image in (before, after)]
    if not all(faces):
        return None
    old, new, skin = shades(before, faces[0], *CHEST), shades(after, faces[1], *CHEST), shades(before, faces[0], *FACE)
    if new is None or old is None or skin is None:
        return None
    more = np.clip(new - old - skin, 0, None) * COLOURED
    return (more / np.maximum(new, 1e-6) * (new > 0.001), faces) if more.sum() >= 0.1 else None


# Where a picture shows the thing, 0 to 1, and not what the other picture has there.
def where(image, colour, other):
    lab = cv2.cvtColor(cv2.resize(image, (144, 256), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2LAB).astype(int)
    light, *tones = lab[..., 0] * 12 // 256, *((lab[..., i] - 90) * 24 // 100 for i in (1, 2))
    inside = np.all([(t >= 0) & (t < 24) for t in tones], axis=0)
    known = colour[(light, *(np.clip(t, 0, 23) for t in tones))] * inside
    return known * (np.abs(soft(image, 1) - other).sum(axis=2) > 45)


# Where the last picture differs from the first, and for every moment which of the two it is closer to.
there = shows = None
if job.get("last"):
    ending = read(job["last"], (width, height))
    begin, end = soft(frames[0], 2), soft(ending, 2)
    new = np.abs(end - begin).sum(axis=2) > 40  # a red can in front of a red shirt differs that little
    if new.mean() > 0.004 and in_arms(new, find(ending)) > 0.1:
        def there(image):  # noqa: F811
            now = soft(image, 2)
            to_begin, to_end = (float(np.abs(now - other).sum(axis=2)[new].mean()) for other in (begin, end))
            return round(to_begin / max(1e-6, to_begin + to_end), 3)

        # Whoever bends down moves as well. What has the same colours in the clothes could show anywhere then, so that much says nothing.
        new_thing = thing(frames[0], ending)
        if new_thing:
            colour, start = new_thing[0], soft(frames[0], 1)
            whole, worn = where(ending, colour, start).sum(), where(frames[0], colour, soft(hero, 1)).sum()
            if whole > 0:
                def shows(image):  # noqa: F811
                    return round(max(0.0, float(where(image, colour, start).sum() - worn) / float(whole)), 3)


# What the character holds is known by its colours. They are looked for in everything around the character that is not the place itself, so
# it may be lowered, or held at the side with one arm.
def holding(without):
    new_thing = thing(without, frames[0])
    if not new_thing:
        return None
    colour, (earlier, first) = new_thing
    place = soft(hero, 1)

    # In faces: 1 is as much as the face is large.
    def amount(image, face):
        x, y, w, h = (v * 256 / height for v in face[:4])
        area = (slice(max(0, int(y + 1.1 * h)), max(0, int(y + 2.95 * h))), slice(max(0, int(x - 1.3 * w)), max(0, int(x + 2.3 * w))))
        return float(where(image, colour, place)[area].sum()) / (w * h)

    whole = amount(frames[0], first)
    # Nobody could tell when it is small, or when the clothes have nearly the same colours.
    return (lambda image, face: round(amount(image, face) / whole, 3)) if whole > max(0.15, 3 * amount(without, earlier)) else None


kept = holding(read(job["without"], (width, height))) if job.get("without") else None

target = None if aim is None else cv2.cvtColor(cv2.resize(aim, (144, 256), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.float32)
WALK = (1, 1.03, 0.97, 1.06, 0.94, 1.09, 0.91)
found = [find(image) for image in frames]
patch = patches([biggest(f) for f in found], aim) if aim is not None and not job.get("walks") else None

out = []
for i, (image, tiny, before, faces) in enumerate(zip(frames, small, [small[0], *small], found)):
    seen = {"faces": [about(image, f) for f in faces], "place": same_place(small[0], tiny), "step": same_view(before, tiny, WALK if job.get("walks") else (1,)), "moves": moves(before, tiny)}
    if target is not None:
        seen["end"] = same_view(target, tiny, WALK[:3])
    if patch:
        seen["patch"] = patch[i]
    if there:
        seen["there"] = there(image)
    if shows:
        seen["shows"] = shows(image)
    if kept and faces:
        seen["kept"] = kept(image, biggest(faces))
    out.append(seen)
print(json.dumps({"hero": box(star) if star else None, "frames": out}))
