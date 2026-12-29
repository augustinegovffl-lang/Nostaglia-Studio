"""Arms, legs and feet of somebody in a clip, and what can be told from them: whether a foot that stands on the ground slides over it, and
whether the legs take turns, as they do in every real walk.

Two files are needed for it, and both are optional: YOLOX for people finds whoever is in the picture, also drawn ones and figures of clay, and
RTMW finds 133 points on them, among them the big toe, the small toe and the heel of each foot."""
import cv2
import numpy as np

from pictures import network, pictures

RATE = 12  # pictures a second
AGAIN = 8  # after so many pictures the person is looked for anew
SEEN = 1.6  # from here on a point is where RTMW says. It is unsure below, for example behind a leg
SWING = 0.15  # so far a foot has to swing back and forth, in body heights, for a walk that is seen from the side
FEET = {"left": (17, 19), "right": (20, 22)}  # the big toe and the heel


class Body:
    def __init__(self, people, points):
        self.people_net, self.points_net = network(people), network(points)

    def people(self, image, sure=0.4):
        """Everybody as [left, top, right, bottom, how sure]."""
        height, width = image.shape[:2]
        scale = min(640 / height, 640 / width)
        small = cv2.resize(image, (int(width * scale), int(height * scale)))
        whole = np.full((640, 640, 3), 114, np.uint8)
        whole[:small.shape[0], :small.shape[1]] = small
        self.people_net.setInput(whole.transpose(2, 0, 1)[None].astype(np.float32))
        found = self.people_net.forward().reshape(-1, 5)
        return [np.r_[f[:4] / scale, f[4]] for f in found if f[4] > sure]

    def points(self, image, box, wide=288, tall=384):
        """133 points as [x, y, how sure]."""
        left, top, right, bottom = box[:4]
        w, h = (right - left) * 1.25, (bottom - top) * 1.25
        w, h = (w, w * tall / wide) if w / h > wide / tall else (h * wide / tall, h)
        x, y = (left + right) / 2 - w / 2, (top + bottom) / 2 - h / 2
        cut = cv2.warpAffine(image, np.float32([[wide / w, 0, -x * wide / w], [0, tall / h, -y * tall / h]]), (wide, tall), flags=cv2.INTER_LINEAR)
        cut = (cut[:, :, ::-1].astype(np.float32) - np.float32([123.675, 116.28, 103.53])) / np.float32([58.395, 57.12, 57.375])
        self.points_net.setInput(cut.transpose(2, 0, 1)[None])
        across, down = self.points_net.forward(self.points_net.getUnconnectedOutLayersNames())[:2]
        across, down = across[0], down[0]
        return np.stack([across.argmax(1) / 2 / wide * w + x, down.argmax(1) / 2 / tall * h + y, np.minimum(across.max(1), down.max(1))], 1)


def around(points, width, height):
    """The box around a body that was found, a little larger, or None when hardly anything of it is there."""
    good = points[:23][points[:23, 2] > 1.2]
    if len(good) < 6:
        return None
    left, top = good[:, :2].min(0)
    right, bottom = good[:, :2].max(0)
    more = 0.12 * max(right - left, bottom - top)
    return np.array([max(0, left - more), max(0, top - 1.6 * more), min(width, right + more), min(height, bottom + more)])


def overlap(a, b):
    both = max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))
    return both / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - both + 1e-6)


def follow(body, frames):
    """The largest person through a clip: when, their points, and how everything around them moved since the picture before."""
    times, bodies, ground = [], [], []
    box, before, since = None, None, 0
    for at, image in frames:
        height, width = image.shape[:2]
        if box is None or since >= AGAIN:
            found = body.people(image)
            if found:
                best = max(found, key=lambda b: (0 if box is None else 10 * overlap(b, box)) + (b[2] - b[0]) * (b[3] - b[1]) / (width * height) * b[4])
                box = best[:4] if box is None or overlap(best, box) > 0.3 else box
            since = 0
        since += 1
        points = np.zeros((133, 3)) if box is None else body.points(image, box)
        box = around(points, width, height)
        grey = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        ground.append(np.zeros((0, 4)) if before is None else moved(before, grey, around(bodies[-1], width, height)))
        times.append(at)
        bodies.append(points)
        before = grey
    return np.array(times), np.array(bodies), ground


def moved(a, b, person):
    """Where the points of a picture are in the next one, without those on the person: [[x, y, x there, y there], ...]."""
    free = np.full(a.shape, 255, np.uint8)
    if person is not None:
        left, top, right, bottom = (int(v) for v in person)
        free[top:bottom, left:right] = 0
    points = cv2.goodFeaturesToTrack(a, 500, 0.005, 6, mask=free, blockSize=5)
    if points is None:
        return np.zeros((0, 4))
    how = {"winSize": (21, 21), "maxLevel": 4}
    there, found, _ = cv2.calcOpticalFlowPyrLK(a, b, points, None, **how)
    back, again, _ = cv2.calcOpticalFlowPyrLK(b, a, there, None, **how)
    good = (found[:, 0] == 1) & (again[:, 0] == 1) & (np.linalg.norm(back - points, axis=2)[:, 0] < 0.6)
    return np.concatenate([points[good, 0], there[good, 0]], 1)


def height_of(points):
    """How tall somebody is in the picture, from whatever can be seen of a side: a person is 1 / 0.77 of the way from the shoulder over the hip
    and the knee to the ankle."""
    found = []
    for shoulder, hip, knee, ankle in ((5, 11, 13, 15), (6, 12, 14, 16)):
        def long(*which):
            return sum(np.linalg.norm(points[a, :2] - points[b, :2]) for a, b in zip(which, which[1:]))
        for rank, share, which in ((3, 0.77, (shoulder, hip, knee, ankle)), (2, 0.49, (hip, knee, ankle)), (1, 0.245, (knee, ankle))):
            if points[list(which), 2].min() > 1.0:
                found.append((rank, long(*which) / share))
                break
    best = max((rank for rank, _ in found), default=0)
    return max((tall for rank, tall in found if rank == best), default=np.nan)


def heights(bodies):
    """The same for every picture, without the jumps between them, or None when it is known in too few."""
    each = np.array([height_of(b) for b in bodies])
    known = np.nonzero(~np.isnan(each))[0]
    if len(known) < 6:
        return None
    whole = np.interp(np.arange(len(each)), known, each[known]).astype(np.float32)
    return cv2.GaussianBlur(whole.reshape(1, -1), (0, 0), 3).ravel()


def ground_at(move, spot, tall):
    """How far the ground at this spot moves from one picture to the next. Only what lies around it counts, no walls and no train."""
    if len(move) < 10:
        return None
    a, b = move[:, :2], move[:, 2:]
    near = (a[:, 1] > spot[1] - 0.10 * tall) & (np.abs(a[:, 0] - spot[0]) < 1.6 * tall)
    if near.sum() < 10:
        return None
    matrix, inside = cv2.estimateAffinePartial2D(a[near].astype(np.float32), b[near].astype(np.float32), method=cv2.RANSAC, ransacReprojThreshold=1.2)
    if matrix is None or inside.sum() < 8 or inside.mean() < 0.6:
        return None
    return matrix[:, :2] @ spot + matrix[:, 2] - spot


def slides(times, bodies, ground):
    """How fast the calmer foot moves over the ground, in body heights a second, as {"usual", "most", "at"}, or None when it can't be told.
    Whoever walks or stands always has one foot that stays where it is, so this should be next to nothing."""
    tall = heights(bodies)
    if tall is None:
        return None
    calm = []
    for i in range(2, len(times)):  # over two pictures, because single points tremble a little
        speeds = {}
        for foot, spots in FEET.items():
            for p in spots:
                if min(bodies[i][p, 2], bodies[i - 2][p, 2]) < SEEN:
                    continue
                stays = bodies[i - 2][p, :2].copy()
                for step in (i - 1, i):
                    move = None if stays is None else ground_at(ground[step], stays, tall[i])
                    stays = None if move is None else stays + move
                if stays is not None:
                    speed = np.linalg.norm(bodies[i][p, :2] - stays) / tall[i] / (times[i] - times[i - 2])
                    speeds[foot] = min(speed, speeds.get(foot, np.inf))
        if len(speeds) == 2:
            calm.append((times[i], min(speeds.values())))
    halves = []
    for start in np.arange(times[2], times[-1] - 0.49, 0.25) if len(times) > 3 else []:
        now = [speed for at, speed in calm if start <= at < start + 0.5]
        if len(now) >= 4:
            halves.append((float(np.median(now)), float(start)))
    if not halves:
        return None
    most = max(halves)
    return {"usual": round(float(np.median([h[0] for h in halves])), 3), "most": round(most[0], 3), "at": round(most[1], 2)}


def turns(times, bodies):
    """Whether the feet swing against each other: -1 for a perfect walk, 1 for two legs that move as one, and how far they swing, in body
    heights, as {"against", "swing"}. Only a walk that is seen from the side can be told, so None for every other one."""
    tall = heights(bodies)
    seen = np.array([b[[15, 16], 2].min() > 1.2 and b[[11, 12], 2].min() > 1.0 for b in bodies])
    if tall is None or seen.sum() < 10:
        return None
    hips = bodies[:, [11, 12], :2].mean(1)
    left, right = (bodies[:, 15, :2] - hips) / tall[:, None], (bodies[:, 16, :2] - hips) / tall[:, None]
    each = np.concatenate([side[seen] - side[seen].mean(0) for side in (left, right)])
    way = np.linalg.eigh(np.cov(each.T))[1][:, 1]  # the direction in which they swing the most
    left, right = left @ way, right @ way
    second = max(8, int(round(1 / np.median(np.diff(times)))))
    found = []
    for i in range(0, len(bodies) - second + 1, second // 2):
        now = seen[i:i + second]
        if now.mean() < 0.8:
            continue
        a, b = left[i:i + second][now], right[i:i + second][now]
        swing = float(max(np.ptp(a), np.ptp(b)))
        a, b = a - a.mean(), b - b.mean()
        found.append((float((a * b).sum() / (np.sqrt((a * a).sum() * (b * b).sum()) + 1e-9)), swing))
    if not found:
        return None
    against, swing = (float(np.median([f[k] for f in found])) for k in (0, 1))
    return {"against": round(against, 3), "swing": round(swing, 3)} if swing >= SWING and abs(way[0]) > 0.8 else None


def look(body, ffmpeg, scene, moments):
    """{"slides", "turns"} for the largest person of a clip, or null for what can't be told. Whoever has no feet in the picture is not followed,
    because that takes the longest of everything here."""
    told = {"slides": None, "turns": None, "feet": False}
    for share in moments:
        for _, image in pictures(ffmpeg, scene["file"], at=scene["seconds"] * share):
            for box in sorted(body.people(image), key=lambda b: (b[0] - b[2]) * (b[3] - b[1]))[:1]:
                points = body.points(image, box)
                told["feet"] = told["feet"] or bool(points[[17, 19, 20, 22], 2].min() > SEEN)
        if told["feet"]:
            break
    if told["feet"]:
        seen = follow(body, pictures(ffmpeg, scene["file"], RATE))
        told["slides"], told["turns"] = slides(*seen), turns(*seen[:2])
    return told
