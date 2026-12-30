"""How much somebody or something in a picture still looks like the picture that a person gave of it: the same lines, the same proportions and the
same colours. Nothing has to be fetched for it, and no AI model gives an opinion. It lays the given picture over the place where it is seen, looks
at it in small pieces, and says for each piece whether it is still there, how far it has moved against the others, and whether its colour changed.

It can only tell that when the same side is seen. Somebody who was painted anew in another pose has other lines everywhere, and then it says
that it could not lay the picture over it.

What the numbers mean is decided in src/sight/alike.js."""
import cv2
import numpy as np

SIZE = 420  # the longest side of the given picture while it is compared
LEAST = 60  # smaller than this nothing can be told
CELL = 1 / 9  # how large a piece is, of the longest side
REACH = (0.085, 0.05, 0.035)  # how far a piece is looked for around its place, in three rounds, of the longest side
FLAT = 4  # a piece whose brightness changes less than this has no lines
CALM = 0.01  # how much it takes to believe that something is larger, wider or turned: a hundredth of a piece at its other end
RIM = 500  # one point of this many, of the longest side of the given picture, is taken off all around it
SAME = 14  # of 255: how far a picture of two of them may be from the two files that it was made of, as in areBoth() of public/composite/engine.js
BEHIND = {"wider": 1.75, "seen": 0.3, "cut": 0.1, "rim": 0.15}  # the same as WIDER, SEEN, CUT and RIM in public/composite/behind.js


def opened(file):
    """A picture of a file in points of blue, green, red and how much of it is there, from 0 to 255."""
    image = cv2.imdecode(np.fromfile(file, np.uint8), cv2.IMREAD_UNCHANGED)
    if image is None:
        raise ValueError("this picture can't be read")
    if image.dtype != np.uint8:
        image = (image / 257).astype(np.uint8)
    if image.ndim == 2:
        image = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
    return image if image.shape[2] == 4 else np.dstack([image, np.full(image.shape[:2], 255, np.uint8)])


class Given:
    """The picture that a person gave, cut to what is seen of it. eyes: [[x, y, half as wide, half as high], ...] of the whole file, or none.
    seated: it is a picture of two of them, and only whoever sits in the other one is meant, see alone()."""

    def __init__(self, file, eyes=None, seated=None):
        image = file if isinstance(file, np.ndarray) else opened(file)
        alpha = image[..., 3]
        high, wide = alpha.shape
        self.cover = self.box = None
        if seated:
            alpha, self.cover = alone(image, seated)
            self.box = seated["box"]
        ys, xs = np.nonzero(alpha > 128)
        if not len(xs):
            raise ValueError("this picture is empty")
        x, y, w, h = xs.min(), ys.min(), xs.max() + 1 - xs.min(), ys.max() + 1 - ys.min()
        self.file, self.whole = (wide, high), (x / wide, y / high, w / wide, h / high)  # how large the file is, and which part of it this is
        self.image, self.alpha = image[y:y + h, x:x + w, :3], alpha[y:y + h, x:x + w]
        self.long = max(w, h)
        self.shape = (w / self.long, h / self.long)
        self.eyes = [((ex * wide - x) / self.long, (ey * high - y) / self.long, rx * wide / self.long, ry * high / self.long) for ex, ey, rx, ry in eyes or []]
        self.sizes = {}
        self.points = None

    def cut(self, x, y, w, h, wide, high):
        """The part around a place, w to its left and right and h above and below, that many points large."""
        across, down = 2 * w * self.long / wide, 2 * h * self.long / high
        soft = self.image if max(across, down) <= 1.5 else cv2.GaussianBlur(self.image, (0, 0), 0.4 * max(across, down))
        into = np.float64([[across, 0, (x - w) * self.long], [0, down, (y - h) * self.long]])
        return cv2.warpAffine(soft, into, (wide, high), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)

    def inside(self):
        """Without its outermost points. They still show what was behind it when it was cut out, such as a bright rim, and in the video they mix with what is
        behind it there. So they say nothing about whoever it is."""
        rim = max(1, round(self.long / RIM))
        return cv2.erode(np.pad(self.alpha, rim), np.ones((2 * rim + 1, 2 * rim + 1), np.uint8))[rim:-rim, rim:-rim]

    def at(self, size):
        """The picture this large, with what is around it in its own usual colour, so that no edge is seen that isn't there."""
        size = int(np.clip(size, LEAST, SIZE))
        if size not in self.sizes:
            h, w = self.alpha.shape
            by = size / self.long
            to = (max(8, round(w * by)), max(8, round(h * by)))
            how = cv2.INTER_AREA if by < 1 else cv2.INTER_LINEAR
            solid = self.alpha.astype(np.float32)[..., None] / 255
            seen = cv2.resize(self.image.astype(np.float32) * solid, to, interpolation=how)
            alpha = cv2.resize(self.alpha.astype(np.float32) / 255, to, interpolation=how)
            seen = seen / np.maximum(alpha[..., None], 1e-3)
            usual = np.median(self.image[self.alpha > 128].astype(np.float32), axis=0)
            seen = np.clip(np.where(alpha[..., None] > 0.05, seen, usual), 0, 255).astype(np.float32)
            solid = (cv2.resize(self.inside().astype(np.float32) / 255, to, interpolation=how) > 0.6).astype(np.float32)
            self.sizes[size] = (seen, solid, pieces(seen, solid > 0, size))
        return self.sizes[size]


def behind(who, vehicle, face, neck, cut):
    """Where nothing is shown of somebody who is turned towards the viewer, because they would come out behind their own seat: the same as leftOut() in
    public/composite/behind.js, where it says why. who, vehicle: how much of each is at every point, from 0 to 1. face: the middle of their face, neck: how far
    down their head goes, cut: the line below which nothing of them is seen, all of it in parts of the picture."""
    high, wide = who.shape
    row = lambda part: int(np.clip(np.ceil(part * high - 0.5), 0, high))
    first, last = row(neck), row(cut)
    middle = int(np.clip(np.floor(face[0] * wide), 0, wide - 1))
    head = max(1.0, (neck - face[1]) * high)
    rim = max(2, int(np.floor(BEHIND["rim"] * head + 0.5)))
    # The parts of the vehicle: each goes straight up to one top.
    part, tops, above = np.zeros((high, wide), np.int32), [-1], []
    for y in range(high):
        runs, start = [], 0
        for a, b in np.flatnonzero(np.diff(np.concatenate([[0], vehicle[y] > 0.5, [0]]))).reshape(-1, 2):
            while start < len(above) and above[start][1] < a:
                start += 1
            of, n = 0, start
            while n < len(above) and above[n][0] <= b:
                of = above[n][2] if not of or tops[above[n][2]] < tops[of] else of
                n += 1
            if not of:
                of = len(tops)
                tops.append(y)
            part[y, a:b] = of
            runs.append((a, b, of))
        above = runs
    own = who > 0.5
    columns = np.arange(wide)
    reach = [np.where(m.any(1), np.abs(np.where(m, columns, middle) - middle).max(1), 0) * BEHIND["wider"] for m in (own & (columns < middle), own & (columns > middle))]
    reached = np.abs(columns - middle) <= np.where(columns < middle, reach[0][:, None], reach[1][:, None])
    within = reached.copy()
    within[:first] = within[last:] = False
    covers = np.ones(len(tops), bool)
    covers[0] = False
    while True:
        by = np.zeros((high, wide), np.int32)
        for step in (-1, 1):
            hides, many = np.zeros(high, np.int32), np.zeros(high, np.int32)
            for x in range(middle, wide if step > 0 else -1, step):
                is_, free = part[:, x], part[:, x] == 0
                hides = np.where(covers[is_], is_, hides)
                by[:, x] = np.where(free, hides, 0)
                many = np.where(free & own[:, x], many + 1, 0)
                back = (hides > 0) & (many >= rim)
                if back.any():
                    hides[back] = 0
                    for k in range(rim):
                        by[back, x - k * step] = 0
        by[:first] = 0
        free = (part == 0) & (by == 0)
        over, beside = np.zeros_like(free), np.zeros_like(free)
        over[first + 1:last] = free[first:last - 1]
        beside[:, 1:] |= free[:, :-1]
        beside[:, :-1] |= free[:, 1:]
        beside[first:last - 1] |= free[first + 1:last]
        edge = lambda where: np.bincount(by[(by > 0) & where & within], minlength=len(tops))
        noticed = (edge(over) > BEHIND["seen"] * head) | (edge(beside) > BEHIND["cut"] * head)
        if not (covers & noticed).any():
            break
        covers &= ~noticed
    # Beside the top of a part that covers them they get narrower towards it.
    most, steps, more = int(np.floor(BEHIND["seen"] * head + 0.5)), np.zeros((high, wide), np.int32), np.zeros((high, wide), bool)
    for step in (-1, 1):
        for x in range(middle + step, wide if step > 0 else -1, step):
            open_ = (by[:, x] == 0) & (part[:, x] == 0) & ~own[:, x] & reached[:, x]
            open_[:first] = open_[high - 2:] = False
            for down in (1, 2):
                is_, far = np.roll(by[:, x - step], -down), np.roll(steps[:, x - step], -down)
                new = open_ & (is_ > 0) & (far < most)
                by[new, x], steps[new, x], more[new, x], open_ = is_[new], far[new] + 1, True, open_ & ~new
    lost = np.bincount(by[more], minlength=len(tops))
    by[more & (lost > 1.5 * most * most)[by]] = 0
    return by > 0


def alone(image, seated):
    """Whoever sits in a vehicle, out of the picture of both of them: how much of them is seen at each of its points, and where they are hidden by the vehicle,
    by the line below which nothing of them is seen, or by their own seat, see behind(), both from 0 to 255. seated: {"who", "in", "cut", "front", "face",
    "neck"}, the files of the two and where they are in the picture, see sitting() in src/sight/given.js. When one of the two files was changed since then, the
    picture isn't made of them any more, and then nobody knows what belongs to whom."""
    high, wide = image.shape[:2]

    def laid(one):
        own = opened(one["file"]).astype(np.float32)
        own[..., :3] *= own[..., 3:] / 255  # so that nothing of what is see-through mixes in at the edges
        h, w = own.shape[:2]
        rows = [[a * long / wide, b * long / high, long * (a * 0.5 / wide + b * 0.5 / high + c) - 0.5] for (a, b, c), long in zip(one["rows"], (w, h))]
        return cv2.warpAffine(own, np.float64(rows), (wide, high), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)

    who, vehicle = laid(seated["who"]), laid(seated["in"])
    hidden = np.zeros((high, wide), np.float32) if seated.get("front") else vehicle[..., 3] / 255
    hidden[int(np.clip(round(seated["cut"] * high), 0, high)):] = 1
    seen = who[..., 3] * (1 - hidden)
    sure = seen > 250
    if sure.sum() < 50:
        raise ValueError("nothing is seen of whoever sits in it")
    if np.abs(image[sure][:, :3].astype(np.float32) - who[sure][:, :3]).mean() > SAME:
        raise ValueError("the picture isn't made of these two any more")
    if not seated.get("front"):
        above = who[..., 3] / 255
        above[int(np.clip(round(seated["cut"] * high), 0, high)):] = 0
        hidden[behind(above, vehicle[..., 3] / 255, seated["face"], seated["neck"], seated["cut"])] = 1
    return seen.astype(np.uint8), (hidden * 255).astype(np.uint8)


def pieces(image, solid, size):
    """The small pieces of the picture: [(x, y, w, h, how many lines are in it, which way they can be followed, (column, row))]. Along a straight edge
    nobody can tell whether something has moved, only across it. A column and a row mean the same piece at every size."""
    h, w = solid.shape
    side = max(9, round(size * CELL))
    many = lambda long: max(1, int(np.ceil((long / size - CELL / 2) / (CELL / 2) - 0.25)))
    soft = cv2.GaussianBlur(cv2.cvtColor(image.astype(np.uint8), cv2.COLOR_BGR2GRAY), (0, 0), 0.8).astype(np.float32)
    gx, gy = cv2.Sobel(soft, cv2.CV_32F, 1, 0), cv2.Sobel(soft, cv2.CV_32F, 0, 1)
    inner = cv2.erode(solid.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    found = []
    for row in range(many(h)):
        for column in range(many(w)):
            x, y = round(column * CELL / 2 * size), round(row * CELL / 2 * size)
            x1, y1 = min(w, x + side), min(h, y + side)
            x0, y0 = max(0, x1 - side), max(0, y1 - side)
            inside = solid[y0:y1, x0:x1]
            if inside.mean() < 0.55:
                continue
            spread = float(soft[y0:y1, x0:x1][inside].std())
            m = inner[y0:y1, x0:x1]
            a, b = gx[y0:y1, x0:x1][m], gy[y0:y1, x0:x1][m]
            way = np.array([[np.sum(a * a), np.sum(a * b)], [np.sum(a * b), np.sum(b * b)]]) if m.any() else np.zeros((2, 2))
            (least, most), (along, over) = (lambda v, d: (v, d.T))(*np.linalg.eigh(way))
            known = (max(0.0, least / most - 0.06) / 0.94) ** 1.5 if most > 1e-6 else 0
            found.append((x0, y0, x1 - x0, y1 - y0, spread, np.outer(over, over) + known * np.outer(along, along) if most > 1e-6 else np.zeros((2, 2)), (column, row)))
    return found


def even(image):
    """Only the lines of a picture, as bright in its dark parts as in its bright ones."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY).astype(np.float32)
    wide = max(3.0, max(gray.shape) * 0.03)
    usual = cv2.GaussianBlur(gray, (0, 0), wide)
    off = gray - usual
    far = np.sqrt(cv2.GaussianBlur(off * off, (0, 0), wide)) + 3
    return np.clip(128 + 45 * off / far, 0, 255).astype(np.uint8)


def keypoints(image, solid=None, most=3000):
    finder = cv2.SIFT_create(nfeatures=most, contrastThreshold=0.02, edgeThreshold=15)
    return finder.detectAndCompute(even(image), None if solid is None else (solid > 0).astype(np.uint8) * 255)


def place(given, picture, known=None):
    """Where the given picture may be in this one, the best guess first: 3x3 matrices from the given picture (one long at its longest side) to points
    of this one, each with how many points agree. known: matching points of this picture, when they are there already."""
    image, solid, _ = given.at(SIZE)
    if given.points is None:
        given.points = keypoints(image.astype(np.uint8), cv2.erode(solid, np.ones((3, 3), np.uint8)))
    (own, told), (theirs, seen) = given.points, known or keypoints(picture)
    if told is None or seen is None or len(own) < 4 or len(theirs) < 4:
        return []
    pairs = [p for p in cv2.BFMatcher(cv2.NORM_L2).knnMatch(told, seen, k=2) if len(p) == 2]
    good = [a for a, b in pairs if a.distance < 0.82 * b.distance]
    guesses = []
    for _ in range(3):
        if len(good) < 4:
            break
        a = np.float32([own[m.queryIdx].pt for m in good]) / SIZE
        b = np.float32([theirs[m.trainIdx].pt for m in good])
        move, kept = cv2.estimateAffinePartial2D(a, b, method=cv2.RANSAC, ransacReprojThreshold=max(4.0, 0.006 * max(picture.shape[:2])), maxIters=4000, confidence=0.999)
        if move is None or kept.sum() < 4:
            break
        size = float(np.sqrt(abs(np.linalg.det(move[:, :2]))))
        if LEAST * 0.7 < size < 6 * max(picture.shape[:2]):
            guesses.append((np.vstack([move, [0, 0, 1]]), int(kept.sum())))
        good = [m for m, k in zip(good, kept.ravel()) if not k]
    return guesses


def boxed(given, x, y, w, h):
    """The place, when somebody knows it: the corner and the size of what is seen of it, in points of the picture."""
    return np.array([[w / given.shape[0], 0, x], [0, h / given.shape[1], y], [0, 0, 1]], np.float64)


def through(move, points):
    p = np.hstack([points, np.ones((len(points), 1))]) @ move.T
    return p[:, :2] / p[:, 2:]


def fit(a, b, weigh, slant=True, rounds=12):
    """The best way to lay points a onto points b: moved, turned, larger, wider, and with slant also seen from the side. weigh: for each point which
    ways it tells anything about. First all of them count, and then, step by step, those that go somewhere else than the others count less. Only a few
    pieces know how high something is, such as its head and its feet, so they must not be left out too early."""
    n = len(a)
    x, y = a[:, 0], a[:, 1]
    zero, one = np.zeros(n), np.ones(n)
    move = np.eye(3)
    trust = np.ones(n)
    rows = np.stack([np.stack([x, y, one, zero, zero, zero], 1), np.stack([zero, zero, zero, x, y, one], 1)], 1)  # n, 2, 6
    if slant:
        rows = np.concatenate([rows, np.stack([np.stack([-x * b[:, 0], -y * b[:, 0]], 1), np.stack([-x * b[:, 1], -y * b[:, 1]], 1)], 1)], 2)
    off = np.zeros(n)
    for step in range(rounds):
        w = weigh * trust[:, None, None]
        left = np.einsum("nki,nkl,nlj->ij", rows, w, rows)
        right = np.einsum("nki,nkl,nl->i", rows, w, b)
        if slant:  # as straight as it can be
            left[6, 6] += 0.0004 * n
            left[7, 7] += 0.0004 * n
        # Where hardly any lines say how large it is, it stays as large as it was thought to be. Among many of them this doesn't count.
        for i, same in ((0, 1.0), (1, 0.0), (3, 0.0), (4, 1.0)):
            left[i, i] += CALM
            right[i] += CALM * same
        got = np.linalg.solve(left + 1e-9 * np.eye(len(left)), right)
        move = np.array([[got[0], got[1], got[2]], [got[3], got[4], got[5]], [got[6] if slant else 0, got[7] if slant else 0, 1]])
        far = through(move, a) - b
        off = np.sqrt(np.maximum(0, np.einsum("nk,nkl,nl->n", far, weigh / np.maximum(1e-9, np.trace(weigh, axis1=1, axis2=2))[:, None, None], far)))
        usual = max(0.004, 0.06 * 0.7 ** step)
        trust = 1 / (1 + (off / usual) ** 2)
    return move, off


def sizeof(move):
    return float(np.sqrt(abs(np.linalg.det(move[:2, :2] / move[2, 2]))))


def by_eyes(given, x, y):
    """Whether a piece whose middle is there shows one of its eyes, when somebody marked them."""
    return any(abs(x - ex) < CELL / 2 + w and abs(y - ey) < CELL / 2 + h for ex, ey, w, h in given.eyes)


def lay(given, picture, move, free=None):
    """Lays the given picture over this one, beginning with a rough place, and looks at each of its pieces. Gives None when it is too small or mostly
    outside, or { move, size, seen, found: [{ x, y, how, lies, dx, dy, off, here, own, lines }] } with places and ways in parts of the longest side.
    how: how well a piece fits at best, and lies: how well it fits at the place where it was found.
    free: where nothing stands in front of it, see freed(). What is behind something else is left out as if it was outside of the picture."""
    now = np.array(move, np.float64)
    high, wide = picture.shape[:2]
    result = None
    for turn, reach in enumerate(REACH):
        size = sizeof(now)
        if not np.isfinite(size) or size < LEAST * 0.7 or size > 8 * max(high, wide):
            return None
        work = int(np.clip(size, LEAST, SIZE))
        image, solid, parts = given.at(work)
        h, w = solid.shape
        pad = int(np.ceil(reach * work)) + 1
        # What is seen there, as if it stood as straight as the given picture.
        into = now @ np.array([[1 / work, 0, -pad / work], [0, 1 / work, -pad / work], [0, 0, 1]])
        source, open_ = picture, np.ones(picture.shape[:2], np.float32) if free is None else free
        if size > work * 1.5:  # much larger than it is looked at: made smaller first, so that nothing flickers
            source = cv2.resize(picture, None, fx=work / size, fy=work / size, interpolation=cv2.INTER_AREA)
            open_ = cv2.resize(open_, (source.shape[1], source.shape[0]), interpolation=cv2.INTER_AREA)
            into = np.diag([source.shape[1] / wide, source.shape[0] / high, 1]) @ into
        full = (w + 2 * pad, h + 2 * pad)
        view = cv2.warpPerspective(source, into, full, flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP).astype(np.float32)
        there = cv2.warpPerspective(open_, into, full, flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
        found = []
        for x, y, pw, ph, spread, ways, spot in parts:
            if there[y + pad:y + pad + ph, x + pad:x + pad + pw].mean() < 0.95:
                continue
            mask = solid[y:y + ph, x:x + pw]
            own = image[y:y + ph, x:x + pw]
            how, lies, dx, dy, fits = None, None, 0.0, 0.0, None
            if spread >= FLAT:
                around = view[y:y + ph + 2 * pad, x:x + pw + 2 * pad]
                fits = cv2.matchTemplate(around, own, cv2.TM_CCOEFF_NORMED, mask=np.repeat(mask[..., None], 3, axis=2))
                fits = np.where(np.isfinite(fits), fits, -1)
                clear = there[y:y + ph + 2 * pad, x:x + pw + 2 * pad]
                if clear.min() < 0.95:  # it is not looked for beyond the edge of the picture, or behind what stands in front
                    fits = np.where(cv2.matchTemplate(clear, np.ones((ph, pw), np.float32), cv2.TM_CCORR) >= 0.95 * ph * pw, fits, -1)
                # Of places that fit about as well, the nearest one is meant.
                gy, gx = np.mgrid[0:fits.shape[0], 0:fits.shape[1]]
                near = fits - 0.06 * np.hypot(gx - pad, gy - pad) / max(1, pad)
                _, _, _, (bx, by) = cv2.minMaxLoc(near)
                how = float(fits[by, bx])
                if turn and not top(fits, bx, by):
                    _, _, _, (bx, by) = cv2.minMaxLoc(np.where(tops(fits), near, -9))
                    if not top(fits, bx, by):  # it lies nowhere for sure, so it says nothing about where it is
                        bx, by, ways = pad, pad, np.zeros((2, 2))
                lies, dx, dy = float(fits[by, bx]), bx - pad + finer(fits, bx, by, 0), by - pad + finer(fits, bx, by, 1)
            ax, ay = int(round(x + pad + dx)), int(round(y + pad + dy))
            here = view[ay:ay + ph, ax:ax + pw]
            m = mask[:here.shape[0], :here.shape[1]] > 0
            found.append({
                "x": (x + pw / 2) / work, "y": (y + ph / 2) / work, "how": how, "lies": lies, "dx": dx / work, "dy": dy / work, "off": 0.0, "ways": ways, "lines": spread, "spot": spot, "map": fits, "middle": pad, "points": work,
                "here": [float(v) for v in np.mean(here[m], axis=0)] if m.any() else [0, 0, 0], "own": [float(v) for v in np.mean(own[mask > 0], axis=0)],
            })
        if len(found) < 6:
            return None
        result = {"move": now.copy(), "was": now.copy(), "size": size, "seen": len(found) / len(parts), "found": found}
        good = [f for f in found if f["how"] is not None and f["how"] > 0.5]
        # Eyes that look elsewhere say nothing about where the rest is, so it is laid by the other pieces, when there are enough.
        calm = [f for f in good if not by_eyes(given, f["x"], f["y"])]
        good = calm if len(calm) >= 5 else good
        if len(good) < 5:
            return result
        a = np.array([[f["x"], f["y"]] for f in good])
        b = a + np.array([[f["dx"], f["dy"]] for f in good])
        weigh = np.array([f["ways"] * max(0.0, f["how"]) ** 2 for f in good])
        better, off = fit(a, b, weigh, slant=len(good) >= 12 and turn > 0)
        # No piece was looked for further away than this. When all of it should lie much further off, there were too few lines to tell, such as on a pole.
        corners = np.array([[0, 0], [given.shape[0], 0], [0, given.shape[1]], given.shape], np.float64)
        if np.abs(through(better, corners) - corners).max() > 3 * reach:
            return result
        if turn < len(REACH) - 1:
            now = now @ better
            now /= now[2, 2]
        else:
            for f, v in zip(good, off):
                f["off"] = float(v)
            result["move"] = now @ better
    return result


def fits_at(piece, dx, dy):
    """How well a piece fits at another place, that far from where it was looked for, in parts of the longest side. None where it can't be seen."""
    fits = piece["map"]
    x = float(np.clip(piece["middle"] + dx * piece["points"], 0, fits.shape[1] - 1.001))
    y = float(np.clip(piece["middle"] + dy * piece["points"], 0, fits.shape[0] - 1.001))
    i, j = int(x), int(y)
    if fits[j:j + 2, i:i + 2].min() <= -1:
        return None
    a, b = x - i, y - j
    return float((1 - b) * ((1 - a) * fits[j, i] + a * fits[j, i + 1]) + b * ((1 - a) * fits[j + 1, i] + a * fits[j + 1, i + 1]))


def surer(piece, dx, dy):
    """How much surer it is that a piece lies where it was found than at that other place, 0 when it could as well be there. It compares how much of the
    piece is not explained at either place. So a little more counts a lot for a piece that fits nearly perfectly, and hardly anything in the dark, where
    nothing fits well anyway."""
    best, there = min(piece["lies"], 0.98), fits_at(piece, dx, dy)
    return 0.0 if there is None else float(np.log((1 - np.clip(there, 0, best) ** 2) / (1 - best ** 2)))


def top(fits, x, y):
    """Whether a piece really lies there. Where it fits best at the edge of where it was looked for, it would fit still better further away. That happens to
    a piece in which it only slowly gets darker to one side."""
    return 0 < x < fits.shape[1] - 1 and 0 < y < fits.shape[0] - 1 and fits[y - 1:y + 2, x - 1:x + 2].min() > -1 and fits[y, x] >= fits[y - 1:y + 2, x - 1:x + 2].max()


def tops(fits):
    """All such places."""
    around, edge = np.ones((3, 3), np.uint8), np.pad(fits, 1, constant_values=-1)
    return (fits >= cv2.dilate(edge, around)[1:-1, 1:-1]) & (cv2.erode(edge, around)[1:-1, 1:-1] > -1)


def finer(fits, x, y, axis):
    """The place between two points where it fits best."""
    a = [(y, x - 1), (y, x), (y, x + 1)] if axis == 0 else [(y - 1, x), (y, x), (y + 1, x)]
    if a[0][0] < 0 or a[0][1] < 0 or a[2][0] >= fits.shape[0] or a[2][1] >= fits.shape[1]:
        return 0.0
    before, here, after = (float(fits[p]) for p in a)
    under = before - 2 * here + after
    return float(np.clip(0.5 * (before - after) / under, -0.5, 0.5)) if under < -1e-6 else 0.0


def fits(laid):
    """How well its pieces are found again, from 0 to 1."""
    how = [f["how"] for f in laid["found"] if f["how"] is not None] if laid else []
    return float(np.mean(np.clip(how, 0, 1))) if how else 0.0


def worth(laid):
    """The same, to tell the right place from a wrong one: where only a corner of it could be, it hardly counts."""
    return fits(laid) * laid["seen"] if laid else -1.0


def compare(given, picture, guesses=(), points=None, search=True, free=None, known=None):
    """The best way to lay the given picture over this one, or None. known: where the scene has it. When only a part of it is seen there, that doesn't speak
    against this place, because the scene knows that too, and when it is hardly seen at all, nobody can tell anything about it, wherever something like it may
    be. guesses: other places, such as the one it had a moment ago. search: whether it is looked for everywhere when it is at none of them. free: see lay()."""
    best, value = None, -1.0
    if known is not None:
        best = lay(given, picture, known, free)
        if best is None and not search:
            return None
        value = fits(best) if best else -1.0
    for move in guesses:
        laid = lay(given, picture, move, free)
        if worth(laid) > value:
            best, value = laid, worth(laid)
    if search and value < 0.6:
        for move, _ in place(given, picture, points):
            laid = lay(given, picture, move, free)
            if worth(laid) > value:
                best, value = laid, worth(laid)
    return best


# ---------- What the pieces say together ----------
KEPT = 0.5  # how well a piece has to fit to be the same one
SURE = 0.65  # how well it has to fit to say where it is
STRAY = 0.012  # how far a piece may be from where the others say it is
MOVED = 1.0  # how sure it has to be that a piece lies elsewhere, before it counts as moved, see surer()
PLAIN = 8  # so many pieces with lines it has to have


def aside(given, picture, laid, free=None):
    """Eyes that look elsewhere than in the picture are told on their own, so that they don't count as another face, and nothing is laid by where the
    pupils are. Gives (what lay() gave, without them in that case, and how well the eyes fit, see eyed())."""
    eyes = eyed(given, picture, laid, free) if given.eyes else None
    if eyes is None or eyes >= LOOKS:
        return laid, eyes
    found = [{**f, "off": 0.0} for f in laid["found"] if not by_eyes(given, f["x"], f["y"])]
    good = [f for f in found if f["how"] is not None and f["how"] > 0.5]
    if len(good) < 5:
        return {**laid, "found": found}, eyes
    a = np.array([[f["x"], f["y"]] for f in good])
    b = a + np.array([[f["dx"], f["dy"]] for f in good])
    better, off = fit(a, b, np.array([f["ways"] * max(0.0, f["how"]) ** 2 for f in good]), slant=len(good) >= 12)
    for f, v in zip(good, off):
        f["off"] = float(v)
    without = {**laid, "found": found, "move": laid["was"] @ better}
    return without, max(eyes, eyed(given, picture, without, free) or -1.0)


def told(laid, given=None, picture=None, eyes=None):
    """The numbers of one moment: { size, seen, fits, same, firm, bent, wide, tint, bright, red, colours, parts, eyes }.
    fits     how well its pieces are found again, from 0 to 1, or None when it is so plain that it has hardly any lines
    same     how much of its lines is still there, from 0 to 1
    firm     how much of them fits so well that it can be nothing else, also when something large stands in front of the rest
    bent     how far its parts have moved against each other, of the longest side        wide     how wide it is, next to how wide it was
    tint     how much more of one colour there is in the light        colours  how much of it has another colour than the light explains
    bright   how bright it is seen next to the given picture          red      how much more red than blue there is in it, next to the given picture
    weak     how well the part fits that fits worst, next to the rest, and how high up it is, from 0 at the top to 1
    parts    [[column, row, how well the lines around there fit next to those of the rest, how far they have moved, how high up it is], ...]
    eyes     how well its eyes fit, when somebody marked them and they are large enough, see aside()"""
    found, move = laid["found"], laid["move"]
    lined = [f for f in found if f["how"] is not None]
    count = np.array([min(f["lines"], 25.0) for f in lined])
    how, lies, off = (np.array([f[what] for f in lined]) for what in ("how", "lies", "off"))
    where = np.array([[f["x"], f["y"]] for f in lined]).reshape(-1, 2)
    good = (how >= KEPT) & (off < STRAY * 2.5)
    same = float(count[good].sum() / count.sum()) if len(lined) else None
    firm = float(count[(how >= 0.72) & (off < STRAY)].sum() / count.sum()) if len(lined) else None
    bent, sure = None, (lies >= SURE) & (off < STRAY * 2.5)
    if sure.sum() >= 6:
        order = np.argsort(off[sure])
        share = np.cumsum(count[sure][order]) / count[sure].sum()
        bent = float(off[sure][order][np.searchsorted(share, 0.9)])
    # Of the colours only which one it is counts, and not how bright: the light of the place lies on it. A piece without lines counts where what is
    # around it is still there.
    kept = {f["spot"] for f, ok in zip(lined, good) if ok}
    gone = {f["spot"] for f, ok in zip(lined, good) if not ok}
    beside = lambda f, those: sum((f["spot"][0] + a, f["spot"][1] + b) in those for a in (-1, 0, 1) for b in (-1, 0, 1))
    use = [f for f in found if f["spot"] in kept or (f["how"] is None and beside(f, kept) >= beside(f, gone))]
    tint, colours, bright_as, red = None, None, None, None
    if len(use) >= 6:
        own, here = np.array([f["own"] for f in use]), np.array([f["here"] for f in use])
        (blue, _, reds), (blue_here, _, reds_here) = np.maximum(1.0, own.mean(0)), np.maximum(1.0, here.mean(0))
        bright_as, red = float(here.sum() / max(1.0, own.sum())), float((reds_here / blue_here) / (reds / blue))
        gain = light(own, here)
        lit = np.clip(own * gain[0] + gain[1], 0, 255)
        a, b = lit / np.maximum(1, lit.sum(1, keepdims=True)), here / np.maximum(1, here.sum(1, keepdims=True))
        bright = np.minimum(lit.sum(1), here.sum(1)) > 45
        if bright.sum() >= 5:
            colours = float(np.mean(np.abs(a - b).sum(1)[bright] > 0.12))
        tint = float(gain[0].max() / max(1e-3, gain[0].min()))
    parts, usual = [], max(0.05, float(np.median(np.clip(how, 0, 1)))) if len(lined) else 1
    weak = [(float(np.average(np.clip(how[near], 0, 1), weights=count[near]) / usual), float(where[near, 1].mean() / given.shape[1])) for near in around(where, count)] if given is not None else []
    for f, here in zip(lined, where):
        near = (np.abs(where - here) < CELL * 0.75).all(1)
        if near.sum() >= 4:
            parts.append([*f["spot"], float(np.average(np.clip(how[near], 0, 1), weights=count[near]) / usual), float(np.average(np.minimum(off[near], 0.1), weights=count[near])), float(here[1] / given.shape[1]) if given is not None else 0.5])
    return {"size": laid["size"], "seen": laid["seen"], "fits": fits(laid) if len(lined) >= PLAIN else None, "same": same, "firm": firm, "bent": bent, "wide": told_shape(move), "tint": tint, "bright": bright_as, "red": red, "colours": colours,
            "weak": min(weak, default=None), "parts": parts, "eyes": eyes}


LOOKS = 0.72  # eyes that fit less than this look elsewhere
SEEN = 5  # how many points an eye has to be wide, from its middle on


def eyed(given, picture, laid, free=None):
    """How well its eyes fit, from -1 to 1: the same look, or another one. None when they are too small or not in the picture, or when something stands in front
    of them, see freed(). The iris is a dark spot on something bright, so a glance to the side changes this at once, and the light of the place doesn't."""
    fit = []
    size = laid["size"]
    for x, y, rx, ry in given.eyes:
        if rx * size < SEEN:
            return None
        by = min(1.0, 24 / (rx * size))  # no larger than it has to be
        w, h = max(3, round(1.15 * rx * size * by)), max(3, round(1.3 * ry * size * by))
        own = given.cut(x, y, w / (size * by), h / (size * by), 2 * w + 1, 2 * h + 1)
        reach = max(1, round(0.12 * rx * size * by))
        into = laid["move"] @ np.array([[1 / (size * by), 0, x - (w + reach) / (size * by)], [0, 1 / (size * by), y - (h + reach) / (size * by)], [0, 0, 1]])
        full = (2 * (w + reach) + 1, 2 * (h + reach) + 1)
        seen = np.ones(picture.shape[:2], np.float32) if free is None else free
        if cv2.warpPerspective(seen, into, full, flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP).mean() < 0.97:
            return None
        here = cv2.warpPerspective(picture, into, full, flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP).astype(np.float32)
        got = cv2.matchTemplate(here, own, cv2.TM_CCOEFF_NORMED)
        fit.append(float(got.max()) if np.isfinite(got).all() else 0.0)
    return float(np.mean(fit)) if fit else None


FEW = 0.03  # so much of all lines has to be in a part of it that says anything on its own


def around(where, count):
    """The parts of it that are looked at on their own: for each piece whoever is right around it, when that is enough."""
    for x, y in where:
        near = (np.abs(where - (x, y)) < CELL * 0.75).all(1)
        if near.sum() >= 4 and count[near].sum() >= FEW * count.sum():
            yield near


def told_shape(move):
    """How wide it is next to how high, compared with the given picture: 1 is the same, less is narrower or seen from the side."""
    middle = through(move, np.array([[0.5, 0.5], [0.51, 0.5], [0.5, 0.51]]))
    return float(np.linalg.norm(middle[1] - middle[0]) / max(1e-6, np.linalg.norm(middle[2] - middle[0])))


def light(own, here, rounds=12):
    """How bright each of the three colours is in the light of the place, and how much of the air lies over it: what most of the pieces agree on. Where a
    colour is as bright as it can be, nobody knows how bright it would have been."""
    gain, air = np.ones(3), np.zeros(3)
    for c in range(3):
        known = here[:, c] < 248
        known = known if known.sum() >= 4 else np.ones(len(here), bool)
        x, y = own[known, c], here[known, c]
        trust = np.ones(len(x))
        g, o = float(np.sum(x * y) / max(1.0, np.sum(x * x))), 0.0
        for _ in range(rounds):
            w = trust
            mx, my = np.average(x, weights=w), np.average(y, weights=w)
            spread = np.sum(w * (x - mx) ** 2)
            g = float(np.clip(np.sum(w * (x - mx) * (y - my)) / spread if spread > 50 else g, 0.02, 2.5))
            o = float(np.clip(my - g * mx, -10, 70))
            g = float(np.clip((my - o) / mx, 0.02, 2.5)) if mx > 8 else g  # so that it still goes through the middle of them
            off = np.abs(g * x + o - y)
            usual = max(4.0, float(np.median(off)) * 1.5)
            trust = 1 / (1 + (off / usual) ** 2)
        gain[c], air[c] = g, o
    return gain, air


# ---------- In a clip ----------
FOUND = 0.55  # laid over it at least this well, or it is not taken for the same


def look(ffmpeg, clip, pictures):
    """clip: {"file", "still", "alike": {"rate", "all": [{"file", "eyes", "at": [[n, corners or None, front], ...], "search", "seated"}]}}.
    rate: how many moments of a second are looked at. at: the moments, counted from 0, and the four corners of the picture there from the top left on, from
    0 to 1, when somebody knows them. front: the corners of whatever stands in front of it. From one moment to the next it is followed. search: whether it is looked for everywhere when it is not there.
    seated: only whoever sits in the vehicle of that picture is meant, see alone(). The corners are those of its box then, and after front come the ones where the
    same box is on the vehicle, which hides them.
    Gives {"alike": [[[second, numbers next to the given picture, numbers next to its own first good moment], ...] for each of them]}."""
    rate, wanted = clip["alike"]["rate"], clip["alike"]["all"]
    each = [{"one": one, "given": given_of(one), "at": dict((int(n), rest) for n, *rest in one["at"]), "first": None, "last": None, "moments": []} for one in wanted]
    until = max([n for e in each for n in e["at"]] or [-1])
    for n, (second, picture) in enumerate(pictures(ffmpeg, clip["file"], rate=None if clip.get("still") else rate, exact=True)):
        if n > until:
            break
        high, wide = picture.shape[:2]
        for e in each:
            if n not in e["at"]:
                continue
            if e["given"] is None:
                e["moments"].append([second, None, None])
                continue
            corners, front, flat = (e["at"][n] + [None, None])[:3]
            known = None if corners is None else cornered(e["given"], corners, wide, high)
            free = covered(freed(front, wide, high), e["given"], flat, wide, high) if flat else freed(front, wide, high)
            laid = compare(e["given"], picture, [e["last"]] if e["last"] is not None else [], search=bool(e["one"].get("search")), free=free, known=known)
            if laid is None:
                e["moments"].append([second, None, None])
                continue
            laid, eyes = aside(e["given"], picture, laid, free)
            numbers, then = told(laid, e["given"], picture, eyes), None
            if known is not None:
                numbers.update(next_to(laid, known, e["given"]))
            if (numbers["fits"] or 0) >= FOUND:
                e["last"] = laid["move"]
                if e["first"] is not None:
                    now = lay(e["first"], picture, laid["move"], free)
                    now, eyes = aside(e["first"], picture, now, free) if now else (None, None)
                    then = now and told(now, e["first"], picture, eyes)
                elif laid["seen"] > 0.9 and laid["size"] >= LEAST * 1.5:
                    e["first"] = taken(e["given"], picture, laid["move"])
            e["moments"].append([second, numbers, then])
    return {"alike": [e["moments"] for e in each]}


def given_of(one):
    """The picture that is compared. Of whoever sits in a vehicle None, when nobody can tell any more what of the picture they are."""
    try:
        return Given(one["file"], one.get("eyes"), one.get("seated"))
    except (ValueError, OSError):
        if one.get("seated"):
            return None
        raise


def next_to(laid, known, given):
    """How it lies there next to where the scene has it: { away, far, out, should }. away: how far its parts are from their places, when all of it may have
    been moved, turned or be a little larger, but not wider or bent, of the longest side. far: the same for the part that is furthest away, and how high up
    that is, from 0 to 1. out: how far all of it is from its place. should: as wide, see told()."""
    sure = [f for f in laid["found"] if f["how"] is not None and f["lies"] >= SURE]
    if len(sure) < 6:
        return {"away": None, "far": None, "out": None, "should": told_shape(known)}
    a = np.array([[f["x"], f["y"]] for f in sure])
    b = through(np.linalg.inv(known) @ laid["was"], a + np.array([[f["dx"], f["dy"]] for f in sure]))
    weigh = np.array([f["ways"] for f in sure])
    weigh = weigh / np.maximum(1e-9, np.trace(weigh, axis1=1, axis2=2))[:, None, None]
    count = np.array([min(f["lines"], 25.0) for f in sure])
    x, y, zero, one = a[:, 0], a[:, 1], np.zeros(len(a)), np.ones(len(a))
    rows = np.stack([np.stack([x, -y, one, zero], 1), np.stack([y, x, zero, one], 1)], 1)
    trust = np.ones(len(a))
    for step in range(10):
        w = weigh * (trust * count)[:, None, None]
        got = np.linalg.solve(np.einsum("nki,nkl,nlj->ij", rows, w, rows) + 1e-9 * np.eye(4), np.einsum("nki,nkl,nl->i", rows, w, b))
        far = np.einsum("nki,i->nk", rows, got) - b
        off = np.sqrt(np.maximum(0, np.einsum("nk,nkl,nl->n", far, weigh, far)))
        trust = 1 / (1 + (off / max(0.006, 0.05 * 0.7 ** step)) ** 2)
    # Whoever looks for a piece finds it somewhere. It has only moved when it is clear that it lies there and not where it belongs. In the dark, or when it
    # is small and has hardly any lines, it could be in both places.
    belongs = through(np.linalg.inv(np.linalg.inv(known) @ laid["was"]), np.einsum("nki,i->nk", rows, got))
    off = off * np.clip(np.array([surer(f, *way) for f, way in zip(sure, belongs - a)]) / MOVED, 0, 1)
    order = np.argsort(off)
    share = np.cumsum(count[order]) / count.sum()
    far = [(float(np.average(off[near], weights=count[near])), float(a[near, 1].mean() / given.shape[1])) for near in around(a, count)]
    return {"away": float(off[order][min(len(off) - 1, int(np.searchsorted(share, 0.9)))]), "far": max(far, default=None), "out": float(np.hypot(*(np.einsum("nki,i->nk", rows, got) - a).mean(0))), "should": told_shape(known)}


def freed(front, wide, high):
    """The picture as 1 where nothing stands in front and 0 where something does, or None. front: the corners of everything that does, from 0 to 1."""
    if not front:
        return None
    free = np.ones((high, wide), np.uint8)
    for corners in front:
        where = np.int32([[round(np.clip(x, -4, 5) * wide), round(np.clip(y, -4, 5) * high)] for x, y in corners])
        cv2.fillConvexPoly(free, cv2.convexHull(where), 0)
    by = 2 * max(2, round(0.004 * max(wide, high))) + 1  # a little more, for its edge and its shadow
    return cv2.erode(free, np.ones((by, by), np.uint8)).astype(np.float32)


def covered(free, given, flat, wide, high):
    """The same as freed(), and in front there is also the vehicle that somebody sits in. flat: where the corners of its box are on that vehicle."""
    free = np.ones((high, wide), np.float32) if free is None else free
    left, top, right, bottom = given.box
    a = np.float32([[x * given.file[0], y * given.file[1]] for x, y in ((left, top), (right, top), (right, bottom), (left, bottom))])
    b = np.float32([[x * wide, y * high] for x, y in flat])
    if cv2.contourArea(b) < 16:
        return free
    there = cv2.warpPerspective(given.cover, cv2.getPerspectiveTransform(a, b), (wide, high), flags=cv2.INTER_LINEAR) > 25
    by = 2 * max(1, round(0.002 * max(wide, high))) + 1
    return free * (1 - cv2.dilate(there.astype(np.uint8), np.ones((by, by), np.uint8)))


def cornered(given, corners, wide, high):
    """The place from its four corners, from the top left on, in parts of the picture. Of whoever sits in a vehicle they are the corners of the box, see look()."""
    a = np.float32([[0, 0], [given.shape[0], 0], [given.shape[0], given.shape[1]], [0, given.shape[1]]])
    if given.box:
        left, top, right, bottom = given.box
        x, y, w, h = given.whole
        a = np.float32([[(p - x) / w * given.shape[0], (q - y) / h * given.shape[1]] for p, q in ((left, top), (right, top), (right, bottom), (left, bottom))])
    b = np.float32([[x * wide, y * high] for x, y in corners])
    if cv2.contourArea(b) < 16:
        return None
    return cv2.getPerspectiveTransform(a, b)


def taken(given, picture, move):
    """What is seen there now, as a given picture of its own: in the same light and from the same side as the moments that follow."""
    size = int(np.clip(sizeof(move), LEAST, SIZE))
    h, w = given.at(size)[1].shape
    view = cv2.warpPerspective(picture, move @ np.diag([1 / size, 1 / size, 1]), (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
    alpha = (cv2.resize(given.alpha.astype(np.float32) / 255, (w, h), interpolation=cv2.INTER_AREA if size < given.long else cv2.INTER_LINEAR) > 0.6).astype(np.uint8) * 255
    one = Given(np.dstack([view, alpha]))
    # Its pieces have to be where those of the given picture are, also when its edge is seen a little further in.
    one.image, one.alpha, one.long, one.shape, one.sizes, one.eyes = view, alpha, max(w, h), (w / max(w, h), h / max(w, h)), {}, given.eyes
    return one
