"""Is it still the same person, and do they still wear the same colours?

What finds the faces is in the app anyway. Two more files are optional:
    same    SFace, which was made to tell people apart. It only knows faces that look at the camera
    looks   DINOv2, which knows how alike two pictures are. It says whether a face stays the same through one clip, also while it laughs, turns
            or gets into another light. SFace takes such a face for somebody else
The colours of the clothes are read right below the chin, and need neither of them. The light is taken out of them first: whatever is different
about the colour of the skin comes from the light."""
import collections

import cv2
import numpy as np

from pictures import network, pictures, square

LOOKS, EACH = 9, 3  # so many pictures a second are searched for faces, and every third of them is compared
SURE, LEAST = 0.8, 36  # how sure the finder has to be, and how wide a face has to be in points
GIVEN = 0.5  # how sure in a picture that shows nobody else, see clean_picture
WIDE = 640  # the finder sees best in pictures of this size


class Faces:
    def __init__(self, finder, same=None, looks=None):
        self.finder, self.sizes = finder, {}
        self.same = cv2.FaceRecognizerSF.create(same, "") if same else None
        self.looks = network(looks) if looks else None

    def find(self, image, sure=0.6):
        """Every face as [x, y, w, h, ten numbers for the eyes, the nose and the mouth, how sure]."""
        height, width = image.shape[:2]
        scale = WIDE / max(height, width)
        small = cv2.resize(image, (round(width * scale), round(height * scale)), interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_LINEAR)
        size = (small.shape[1], small.shape[0])
        if (size, sure) not in self.sizes:
            self.sizes[size, sure] = cv2.FaceDetectorYN.create(self.finder, "", size, sure)
        found = self.sizes[size, sure].detect(small)[1]
        return [] if found is None else [np.r_[f[:14] / scale, f[14]] for f in found]

    def who(self, image, face):
        """What SFace knows about a face that looks at the camera, or None."""
        if self.same is None or not looks_at_you(face):
            return None
        return unit(self.same.feature(self.same.alignCrop(image, face.astype(np.float32))).ravel())

    def like(self, image, face):
        """What DINOv2 knows about a face, or None."""
        if self.looks is None:
            return None
        crop = square(image, *face[:4])[:, :, ::-1].astype(np.float32) / 255
        crop = (crop - np.float32([0.485, 0.456, 0.406])) / np.float32([0.229, 0.224, 0.225])
        self.looks.setInput(crop.transpose(2, 0, 1)[None])
        out = self.looks.forward()[0]
        return np.r_[unit(out[0]), unit(out[1:].mean(0))] / np.sqrt(2)


def unit(v):
    return v / (np.linalg.norm(v) + 1e-9)


def looks_at_you(face):
    """From the front, or nearly: the nose is between the eyes, and the eyes are far apart."""
    apart = abs(face[6] - face[4])
    return apart > 0.25 * face[2] and abs(face[8] - (face[4] + face[6]) / 2) / (apart + 1e-6) < 0.45


def clear(face):
    return face[14] >= SURE and min(face[2], face[3]) >= LEAST


# ---------- Clothes ----------
def chest(image, face):
    """The colours right below the chin and those of the skin, or None when that is not in the picture."""
    x, y, w, h = face[:4]
    top, bottom = int(y + 1.35 * h), min(image.shape[0], int(y + 2.1 * h))
    left, right = max(0, int(x)), min(image.shape[1], int(x + w))
    if bottom - top < 0.4 * h or right - left < 0.6 * w or top < 0:
        return None
    skin = image[max(0, int(y + h * 0.2)):int(y + h * 0.8), max(0, int(x + w * 0.2)):int(x + w * 0.8)]
    return (colours(image[top:bottom, left:right]), np.median(colours(skin), 0)) if skin.size else None


def colours(part):
    return cv2.cvtColor(cv2.resize(part, (48, 48), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2LAB).reshape(-1, 3)[:, 1:].astype(float)


def spread(points):
    """How much of which colour there is. How light or dark it is doesn't count."""
    much = np.histogramdd(points, bins=(16, 16), range=((64, 192), (64, 192)))[0]
    much = cv2.GaussianBlur(much.astype(np.float32), (0, 0), 1.0).ravel()
    return much / max(1e-9, much.sum())


def same_colours(a, b):
    """1 for the same colours, 0 for none in common. The second one is brought into the light of the first."""
    return float(np.sqrt(spread(a[0]) * spread(b[0] + a[1] - b[1])).sum())


# ---------- Through a clip ----------
def overlap(a, b):
    x, y = max(a[0], b[0]), max(a[1], b[1])
    both = max(0, min(a[0] + a[2], b[0] + b[2]) - x) * max(0, min(a[1] + a[3], b[1] + b[3]) - y)
    return both / (a[2] * a[3] + b[2] * b[3] - both + 1e-6)


def follow(eyes, frames):
    """Everybody whose face can be seen, as a list of moments {at, face, who, like, chest} for each of them."""
    people, last = collections.defaultdict(list), {}
    for n, (at, image) in enumerate(frames):
        taken = set()
        for face in sorted(eyes.find(image), key=lambda f: -f[14]):
            near = max(((overlap(face, f), i) for i, (f, seen) in last.items() if i not in taken and n - seen <= 3), default=(0, None))
            i = near[1] if near[0] > 0.25 else len(last)
            taken.add(i)
            last[i] = (face, n)
            if n % EACH == 0 and clear(face):
                people[i].append({"at": at, "face": face, "who": eyes.who(image, face), "like": eyes.like(image, face), "chest": chest(image, face)})
    return list(people.values())


def lowest_second(alike, times):
    """alike(a, b) of two moments. The second in which somebody looks least like they usually do, as [how much, when], or None when they
    can't be followed for long enough. Usually is the moment that is most like all the others."""
    if len(times) < 4:
        return None
    each = np.array([[alike(a, b) for b in range(len(times))] for a in range(len(times))])
    usual = each[int(np.median(each, 1).argmax())]
    seconds = [float(np.median(usual[i:i + 3])) for i in range(len(times) - 2)]
    worst = int(np.argmin(seconds))
    return [round(seconds[worst], 3), round(times[worst + 1], 2)]


def changes(people):
    """Whoever changes the most inside of the clip: {"stays": the face, "wears": the colours}, each as [how much, when] or None."""
    stays = [lowest_second(lambda a, b, p=p: float(p[a]["like"] @ p[b]["like"]), [m["at"] for m in p]) for p in people if p[0]["like"] is not None]
    dressed = [[m for m in p if m["chest"]] for p in people]
    wears = [lowest_second(lambda a, b, p=p: same_colours(p[a]["chest"], p[b]["chest"]), [m["at"] for m in p]) for p in dressed]
    return {"stays": min((s for s in stays if s), default=None), "wears": min((w for w in wears if w), default=None)}


# ---------- Through a whole video ----------
MAYBE = 0.2  # a wheel is a face for the finder now and then. It looks less like any face than this
AS_USUAL, EXAMPLES = 0.5, 2


def largest(people, clean):
    """The largest face at each moment, without what is no face at all."""
    each = collections.defaultdict(list)
    for m in (m for p in people for m in p):
        if m["like"] is None or clean["like"] is None or m["like"] @ clean["like"] >= MAYBE:
            each[m["at"]].append(m)
    return [max(each[at], key=lambda m: m["face"][2] * m["face"][3]) for at in sorted(each)]


def good_example(m):
    f = m["face"]
    apart = abs(f[6] - f[4]) + 1e-6
    return m["who"] is not None and f[2] >= 60 and f[14] >= 0.85 and abs(f[8] - (f[4] + f[6]) / 2) / apart < 0.25 and abs(f[7] - f[5]) / apart < 0.2


def middle(values):
    return float(np.median(values)) if len(values) else None


def next_to(clean, scenes):
    """How much somebody looks like themselves in each scene. One clean picture alone says too little about somebody who laughs, cries and
    turns around. So the one or two scenes in which they look most like it become examples too, and then every scene is laid next to all of them.
    scenes: {id: the largest faces of the scene}. Gives {id: {"face", "looks", "first", "examples"}}."""
    def like(example, scene, what="who"):
        return middle([float(m[what] @ example[what]) for m in scene if m["who"] is not None and m[what] is not None])

    scenes = {i: s for i, s in scenes.items() if any(m["who"] is not None for m in s)}
    if clean["who"] is None or not scenes:
        return {}
    alone = {i: like(clean, s) for i, s in scenes.items()}
    examples = []
    for i in sorted(alone, key=lambda i: -alone[i]):
        good = [m for m in scenes[i] if good_example(m)]
        if alone[i] >= AS_USUAL and good and len(examples) < EXAMPLES:
            examples.append((i, max(good, key=lambda m: m["face"][14] * m["face"][2] ** 0.25)))
    told = {}
    for i, scene in scenes.items():
        those = [clean, *(m for n, m in examples if n != i)]
        front = [m for m in scene if m["who"] is not None]
        both = [alone[i], like(clean, scene, "like") if clean["like"] is not None else None]
        told[i] = {
            "face": round(float(np.mean([like(e, scene) for e in those])), 3), "first": round(float(np.mean([like(e, front[:1]) for e in those])), 3),
            "looks": round(float(np.mean([like(e, scene, "like") for e in those])), 3) if clean["like"] is not None else None, "examples": len(those),
            "clean": round(sum(both), 3) if None not in both else None,
        }
    return told


def clean_picture(eyes, ffmpeg, files):
    """The face that somebody should have. Of several pictures the one in which they look at the camera, and then the largest one. Several pictures are
    those that somebody gave of their own character. There is nothing else in them that could be taken for a face, so a drawn one counts as well, of
    which the finder is less sure."""
    found = []
    sure = SURE if isinstance(files, str) else GIVEN
    for file in [files] if isinstance(files, str) else files:
        for _, image in pictures(ffmpeg, file):
            face = max((f for f in eyes.find(image, min(sure, 0.6)) if f[14] >= sure and min(f[2], f[3]) >= LEAST), key=lambda f: f[2] * f[3], default=None)
            if face is not None:
                found.append({"face": face, "who": eyes.who(image, face), "like": eyes.like(image, face), "chest": chest(image, face)})
    return max(found, key=lambda m: (m["who"] is not None, m["face"][2] * m["face"][3]), default=None)


def look(eyes, ffmpeg, clips):
    """Goes through all clips and gives (id, {
        "faces": at how many moments a clear face was there,
        "stays", "wears": how much whoever changes the most in this clip looks like themselves in their worst second, and when,
        "face", "looks": how much the only person of a scene looks like their clean picture and the best scenes, as SFace and as DINOv2,
        "first": the same for the first moment, "examples": how many pictures it was laid next to,
        "clean": "face" and "looks" added, next to the clean picture alone, "fits": the most that this is in any other scene of the video,
        "usual": what "face" is in the better half of the scenes of this person, or None when there are fewer than three,
        "colours": how much their clothes have the colours of the clean picture or of another scene})."""
    seen, cleans = {}, {}
    for clip in clips:
        try:
            seen[clip["id"]] = [p for p in follow(eyes, pictures(ffmpeg, clip["file"], None if clip.get("still") else LOOKS)) if p]
        except Exception as err:
            yield clip["id"], {"failed": str(err)[:300]}
    by_person = collections.defaultdict(list)
    for clip in clips:
        if clip["id"] in seen and clip.get("model"):
            by_person[tuple(clip["model"]) if isinstance(clip["model"], list) else clip["model"]].append(clip["id"])
    told = {i: {"faces": sum(len(p) for p in people), **changes(people)} for i, people in seen.items()}
    for model, ids in by_person.items():
        clean = clean_picture(eyes, ffmpeg, model)
        if clean is None:
            continue
        scenes = {i: largest(seen[i], clean) for i in ids}
        for i, known in next_to(clean, scenes).items():
            told[i].update(known)
        better = sorted((told[i]["face"] for i in ids if told[i].get("face") is not None), reverse=True)
        dressed = {i: [m["chest"] for m in s if m["chest"]] for i, s in scenes.items()}
        for i in ids:
            told[i]["fits"] = max((told[n]["clean"] for n in ids if n != i and told[n].get("clean") is not None), default=None)
            if len(better) > 2:
                told[i]["usual"] = round(float(np.median(better[:(len(better) + 1) // 2])), 3)
            others = [*([clean["chest"]] if clean["chest"] else []), *(d[len(d) // 2] for n, d in dressed.items() if n != i and d)]
            alike = [middle([same_colours(o, c) for c in dressed[i]]) for o in others] if dressed[i] else []
            told[i]["colours"] = round(max(alike), 3) if alike else None
    for clip in clips:
        if clip["id"] in told:
            yield clip["id"], told[clip["id"]]
