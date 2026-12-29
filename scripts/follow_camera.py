"""Works out the real way of a camera through the place of a video: where the eyes are and where they look, in every picture.

It finds the same small spots of the place in many pictures and solves for a camera and spots in space that fit all of them (what film
people call camera tracking). Things that move by themselves don't fit and are left out. No model and no download, only OpenCV and numpy.

way(pictures) -> {"eyes": [[right, up, forward, yaw, pitch, roll], ...], "sure": 0..1, "off": px, "view": degrees, "floor": bool} or None.
Metres when a floor was found (the eyes are taken to be 1.6 m above it in the first picture), otherwise parts of the way itself.
"""
import cv2
import numpy as np

EYES = 1.6  # metres above the floor


def _near(a, b, keep=0.78):
    """Pairs of spots that look alike in both pictures."""
    if a is None or b is None or len(a) < 8 or len(b) < 8:
        return np.empty((0, 2), int)
    found = cv2.BFMatcher(cv2.NORM_L2).knnMatch(a, b, k=2)
    pairs = [(m[0].queryIdx, m[0].trainIdx) for m in found if len(m) == 2 and m[0].distance < keep * m[1].distance]
    taken, clean = set(), []
    for q, t in pairs:
        if t not in taken:
            taken.add(t)
            clean.append((q, t))
    return np.array(clean, int).reshape(-1, 2)


def _written_over(pictures):
    """Where the picture never changes although the camera moves: a mark or a name laid over the video."""
    edges = [cv2.Laplacian(cv2.GaussianBlur(p, (3, 3), 0), cv2.CV_32F) for p in pictures[:: max(1, len(pictures) // 24)]]
    steady = np.abs(np.mean(edges, 0)) / (np.std(edges, 0) + 3)
    return cv2.dilate((steady > 0.9).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0


def _spin(v):
    return cv2.Rodrigues(np.asarray(v, float).reshape(3, 1))[0]


def _fit(cams, points, seen, focal, rounds=12, free_focal=True):
    """Moves all cameras and spots a little until the spots land where they were seen. seen: rows of camera, spot, x, y."""
    c, p = seen[:, 0].astype(int), seen[:, 1].astype(int)
    xy = seen[:, 2:]
    many, spots = len(cams), len(points)
    damp = 1e-3

    def off(cams, points, focal):
        turned = np.einsum("nij,nj->ni", np.array([_spin(v) for v in cams[:, :3]])[c], points[p])
        q = turned + cams[c, 3:]
        z = np.where(np.abs(q[:, 2]) < 1e-6, 1e-6, q[:, 2])
        return turned, q, z, np.stack([focal * q[:, 0] / z, focal * q[:, 1] / z], 1) - xy

    def cost(r, z):
        far = np.linalg.norm(r, axis=1)
        return np.where(z <= 0, 50.0, np.where(far < 1.5, far**2, 3 * far - 2.25)).sum()

    turned, q, z, r = off(cams, points, focal)
    best = cost(r, z)
    for _ in range(rounds):
        far = np.linalg.norm(r, axis=1)
        w = np.where(z <= 0, 0, np.where(far < 1.5, 1, 1.5 / np.maximum(far, 1e-9)))
        n = len(c)
        dq = np.zeros((n, 2, 3))
        dq[:, 0, 0] = dq[:, 1, 1] = focal / z
        dq[:, 0, 2], dq[:, 1, 2] = -focal * q[:, 0] / z**2, -focal * q[:, 1] / z**2
        cross = np.zeros((n, 3, 3))
        t = turned
        cross[:, 0, 1], cross[:, 0, 2], cross[:, 1, 0], cross[:, 1, 2], cross[:, 2, 0], cross[:, 2, 1] = t[:, 2], -t[:, 1], -t[:, 2], t[:, 0], t[:, 1], -t[:, 0]
        A = np.concatenate([dq @ cross, dq], 2)
        rot = np.array([_spin(v) for v in cams[:, :3]])
        B = dq @ rot[c]
        F = np.stack([q[:, 0] / z, q[:, 1] / z], 1)
        size = many * 6 + 1
        H = np.zeros((size, size))
        g = np.zeros(size)
        Hc, gc = np.zeros((many, 6, 6)), np.zeros((many, 6))
        np.add.at(Hc, c, np.einsum("n,nki,nkj->nij", w, A, A))
        np.add.at(gc, c, np.einsum("n,nki,nk->ni", w, A, r))
        Hp, gp = np.zeros((spots, 3, 3)), np.zeros((spots, 3))
        np.add.at(Hp, p, np.einsum("n,nki,nkj->nij", w, B, B))
        np.add.at(gp, p, np.einsum("n,nki,nk->ni", w, B, r))
        Hf = np.zeros((many, 6))
        np.add.at(Hf, c, np.einsum("n,nki,nk->ni", w, A, F))
        for k in range(many):
            H[k * 6 : k * 6 + 6, k * 6 : k * 6 + 6] = Hc[k]
            H[k * 6 : k * 6 + 6, -1] = H[-1, k * 6 : k * 6 + 6] = Hf[k]
            g[k * 6 : k * 6 + 6] = gc[k]
        H[-1, -1] = (w[:, None] * F * F).sum()
        g[-1] = (w[:, None] * F * r).sum()
        W = np.einsum("n,nki,nkj->nij", w, A, B)
        Wf = np.zeros((spots, 3))
        np.add.at(Wf, p, np.einsum("n,nk,nkj->nj", w, F, B))
        order = np.argsort(p, kind="stable")
        starts = np.searchsorted(p[order], np.arange(spots + 1))
        while True:
            S = H + np.diag(np.diag(H) * damp + 1e-9)
            s = g.copy()
            inv = np.linalg.inv(Hp + (np.einsum("nii->ni", Hp)[:, :, None] * np.eye(3)) * damp + np.eye(3) * 1e-6)
            for j in range(spots):
                rows = order[starts[j] : starts[j + 1]]
                if not len(rows):
                    continue
                at = np.concatenate([(c[rows][:, None] * 6 + np.arange(6)).ravel(), [size - 1]])
                block = np.concatenate([W[rows].reshape(-1, 3), Wf[j : j + 1]])
                left = block @ inv[j]
                S[np.ix_(at, at)] -= left @ block.T
                s[at] -= left @ gp[j]
            hold = list(range(6)) + ([] if free_focal else [size - 1])
            S[hold, :] = 0
            S[:, hold] = 0
            S[hold, hold] = 1
            s[hold] = 0
            step = np.linalg.solve(S, -s)
            back = gp.copy()
            np.add.at(back, p, np.einsum("nij,ni->nj", W, step[:-1].reshape(-1, 6)[c]))
            back += Wf * step[-1]
            move = -np.einsum("nij,nj->ni", inv, back)
            now = cams.copy()
            for k in range(many):
                now[k, :3] = cv2.Rodrigues(_spin(step[k * 6 : k * 6 + 3]) @ rot[k])[0].ravel()
            now[:, 3:] += step[:-1].reshape(-1, 6)[:, 3:]
            tried = off(now, points + move, focal + step[-1])
            new = cost(tried[3], tried[2])
            if new < best:
                break
            damp *= 8
            if damp > 1e6:
                return cams, points, focal, r, z
        done = best - new < best * 1e-4
        cams, points, focal, best = now, points + move, focal + step[-1], new
        turned, q, z, r = tried
        damp = max(damp / 5, 1e-7)
        if done:
            break
    return cams, points, focal, r, z


def _tracks(spots, looks, wide, high):
    """The same spot through all pictures: every pair of pictures is compared, and what doesn't move like one place is left out."""
    many = len(spots)
    starts = np.concatenate([[0], np.cumsum([len(s) for s in spots])])
    parent = np.arange(starts[-1])

    def root(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    strong = {}
    for i in range(many):
        for j in range(i + 1, many):
            if j - i > 12 and (j - i) % 3:
                continue
            m = _near(looks[i], looks[j])
            if len(m) < 25:
                continue
            try:
                _, ok = cv2.findFundamentalMat(spots[i][m[:, 0]], spots[j][m[:, 1]], cv2.USAC_MAGSAC, 1.0, 0.999, 2000)
            except cv2.error:  # these two pictures fit nothing at all
                continue
            if ok is None or ok.sum() < 20:
                continue
            m = m[ok.ravel() > 0]
            strong[i, j] = m
            for a, b in m:
                x, y = root(starts[i] + a), root(starts[j] + b)
                if x != y:
                    parent[x] = y
    groups = {}
    for i in range(many):
        for s in range(len(spots[i])):
            groups.setdefault(root(starts[i] + s), []).append((i, s))
    kept = []
    for g in groups.values():
        cams = [i for i, _ in g]
        if len(g) >= 3 and len(set(cams)) == len(g):
            kept.append(dict(g))
    return kept, strong


def _solve(spots, looks, wide, high, focal, ready=None):
    """Cameras for as many of the pictures as possible, beginning with two that show the place well from two sides."""
    many = len(spots)
    tracks, strong = ready or _tracks(spots, looks, wide, high)
    seen_by = [{} for _ in range(many)]
    for k, t in enumerate(tracks):
        for i, s in t.items():
            seen_by[i][k] = spots[i][s].astype(float)

    def camera():
        return np.array([[focal, 0, 0], [0, focal, 0], [0, 0, 1.0]])

    start, best = None, 0
    for i, j in strong:
        both = [k for k in seen_by[i] if k in seen_by[j]]
        if len(both) < 60:
            continue
        a, b = (np.array([seen_by[c][k] for k in both]) for c in (i, j))
        E, ok = cv2.findEssentialMat(a, b, camera(), cv2.RANSAC, 0.999, 1.2)
        if E is None or E.shape != (3, 3):
            continue
        good, R, t, ok, X = cv2.recoverPose(E, a, b, camera(), distanceThresh=200, mask=ok)
        ok = ok.ravel() > 0
        if good < 45:
            continue
        # A place that is flat to the eyes says nothing: one plane must not explain it all.
        _, flat = cv2.findHomography(a, b, cv2.RANSAC, 2.0)
        X = (X[:3] / X[3]).T[ok]
        to = X + (R.T @ t).ravel()
        angle = np.degrees(np.arccos(np.clip((X * to).sum(1) / np.linalg.norm(X, axis=1) / np.linalg.norm(to, axis=1), -1, 1)))
        score = min(np.median(angle), 10) * np.sqrt(good) * good / len(both) * (1.15 - flat.mean() if flat is not None else 0.1)
        if np.median(angle) > 1.5 and score > best:
            start, best = (i, j, R, t, [k for k, o in zip(both, ok) if o], X), score
    if not start:
        return None
    i, j, R, t, ks, X = start
    cams = {i: np.zeros(6), j: np.concatenate([cv2.Rodrigues(R)[0].ravel(), t.ravel()])}
    points = {k: x for k, x in zip(ks, X)}
    wrong = set()  # (camera, track) that doesn't fit

    def adjust(rounds):
        nonlocal focal
        order = [i] + [c for c in sorted(cams) if c != i]
        ids = sorted(points)
        place = {k: n for n, k in enumerate(ids)}
        seen = np.array([[n, place[k], *xy] for n, c in enumerate(order) for k, xy in seen_by[c].items() if k in place and (c, k) not in wrong], float)
        got, pts, focal_now, r, z = _fit(np.array([cams[c] for c in order]), np.array([points[k] for k in ids]), seen, focal, rounds, len(cams) > 8)
        focal = float(np.clip(focal_now, 0.45 * high, 2 * high))
        for c, v in zip(order, got):
            cams[c] = v
        for k, x in zip(ids, pts):
            points[k] = x
        # What was left out may fit by now, and the other way round.
        for c in order:
            here = [k for k in seen_by[c] if k in points]
            q = np.array([points[k] for k in here]) @ _spin(cams[c][:3]).T + cams[c][3:]
            far = np.linalg.norm(focal * q[:, :2] / np.where(np.abs(q[:, 2:]) < 1e-6, 1e-6, q[:, 2:]) - np.array([seen_by[c][k] for k in here]), axis=1)
            for k, f, deep in zip(here, far, q[:, 2]):
                (wrong.add if f > 3 or deep <= 0 else wrong.discard)((c, k))
        times = {}
        for c in order:
            for k in seen_by[c]:
                if k in points and (c, k) not in wrong:
                    times[k] = times.get(k, 0) + 1
        for k in [k for k in points if times.get(k, 0) < 2]:
            del points[k]
        return float(np.median(np.linalg.norm(r, axis=1)))

    def more_points():
        views = {}
        for c in cams:
            for k in seen_by[c]:
                if k not in points:
                    views.setdefault(k, []).append(c)
        at = {c: (_spin(v[:3]), v[3:]) for c, v in cams.items()}
        for k, cs in views.items():
            if len(cs) < 2:
                continue
            rows, centres = [], []
            for c in cs:
                Rc, tc = at[c]
                x, y = seen_by[c][k] / focal
                P = np.hstack([Rc, tc[:, None]])
                rows += [x * P[2] - P[0], y * P[2] - P[1]]
                centres.append(-Rc.T @ tc)
            X = np.linalg.svd(np.array(rows))[2][-1]
            if abs(X[3]) < 1e-9:
                continue
            X = X[:3] / X[3]
            rays = X - np.array(centres)
            rays /= np.linalg.norm(rays, axis=1)[:, None] + 1e-12
            if np.degrees(np.arccos(np.clip((rays @ rays.T).min(), -1, 1))) < 1.5:
                continue
            fits = 0
            for c in cs:
                q = at[c][0] @ X + at[c][1]
                fits += q[2] > 0 and np.linalg.norm(focal * q[:2] / q[2] - seen_by[c][k]) < 3
            if fits >= max(2, 0.6 * len(cs)):
                points[k] = X

    adjust(8)
    refused = {}
    while len(cams) < many:
        ready = sorted(((sum(k in points for k in seen_by[c]), c) for c in range(many) if c not in cams), reverse=True)
        ready = [(n, c) for n, c in ready if n >= 20 and refused.get(c, 0) < n]
        if not ready:
            break
        n, new = ready[0]
        ks = [k for k in seen_by[new] if k in points]
        X, xy = np.array([points[k] for k in ks]), np.array([seen_by[new][k] for k in ks])
        good, rv, tv, ok = cv2.solvePnPRansac(X, xy, camera(), None, None, None, False, 1000, 3.5, 0.9999, None, cv2.SOLVEPNP_SQPNP)
        if not good or ok is None or len(ok) < max(15, 0.4 * len(ks)):
            refused[new] = n + 5
            continue
        ok = ok.ravel()
        rv, tv = cv2.solvePnPRefineLM(X[ok], xy[ok], camera(), None, rv, tv)
        cams[new] = np.concatenate([rv.ravel(), tv.ravel()])
        inside = set(ok.tolist())
        for a, k in enumerate(ks):
            if a not in inside:
                wrong.add((new, k))
        more_points()
        if len(cams) < 8 or len(cams) % 5 == 0:
            adjust(5)
    off = 0
    for _ in range(3):
        more_points()
        off = adjust(12)
    ids = sorted(points)
    place = {k: n for n, k in enumerate(ids)}
    of = [{tracks[k][c]: place[k] for k in seen_by[c] if k in place and (c, k) not in wrong} for c in range(many)]
    cams = {c: v for c, v in cams.items() if len(of[c]) >= 20}
    counts = np.zeros(len(ids))
    for c in cams:
        for k in of[c].values():
            counts[k] += 1
    return cams, np.array([points[k] for k in ids]), counts, focal, off, of


def _believable(got):
    """The pictures whose camera fits those just before and after. Nobody's head jumps to another place for one picture."""
    at = sorted(got)
    turn = np.array([_spin(got[i][:3]) for i in at])
    place = np.array([-r.T @ got[i][3:] for r, i in zip(turn, at)])
    usual = np.median(np.linalg.norm(np.diff(place, axis=0), axis=1)) + 1e-9
    fine = []
    for n in range(len(at)):
        near = [k for k in range(max(0, n - 3), min(len(at), n + 4)) if k != n]
        away = np.linalg.norm(place[n] - np.median(place[near], axis=0))
        spread = np.median(np.linalg.norm(place[near] - np.median(place[near], axis=0), axis=1))
        side = np.median(np.degrees([np.arccos(np.clip((turn[n][2] @ turn[k][2]), -1, 1)) for k in near]))
        if away < 4 * spread + 6 * usual and side < 25:
            fine.append(at[n])
    return fine


def _floor(points, centres, ups):
    """The plane that most spots lie in, below the eyes and level with the way somebody holds the head."""
    up = ups.mean(0)
    up /= np.linalg.norm(up)
    rng = np.random.default_rng(1)
    best = (0, None, None)
    for _ in range(6000):
        a, b, c = points[rng.choice(len(points), 3, replace=False)]
        n = np.cross(b - a, c - a)
        if np.linalg.norm(n) < 1e-9:
            continue
        n /= np.linalg.norm(n)
        if n @ up < 0:
            n = -n
        high = (centres - a) @ n
        # The floor is below the eyes, and nobody gets twice as tall on the way.
        if n @ up < 0.35 or high.min() <= 0 or high.max() > 2.2 * high.min():
            continue
        near = np.abs((points - a) @ n) < 0.02 * np.median(high)
        if near.sum() > best[0]:
            best = (int(near.sum()), n, near)
    many, n, near = best
    if n is None or many < max(25, 0.08 * len(points)):
        return None
    on = points[near]
    middle = on.mean(0)
    m = np.linalg.svd(on - middle)[2][2]
    m = m if m @ n > 0 else -m
    return m, middle, many / len(points)


def way(pictures, most=60):
    """pictures: grey pictures of one unbroken take, one after the other."""
    high, wide = pictures[0].shape
    step = max(1, int(np.ceil(len(pictures) / most)))
    some = list(range(0, len(pictures), step))
    if some[-1] != len(pictures) - 1:
        some.append(len(pictures) - 1)
    over = _written_over(pictures)
    sift = cv2.SIFT_create(1500, contrastThreshold=0.012)
    even = cv2.createCLAHE(2.5, (8, 8))

    def spots_of(p):
        found, looks = sift.detectAndCompute(even.apply(p), np.where(over, 0, 255).astype(np.uint8))
        xy = np.array([k.pt for k in found], np.float32).reshape(-1, 2) - np.float32([wide / 2, high / 2])
        if looks is not None:
            looks = np.sqrt(looks / (np.abs(looks).sum(1, keepdims=True) + 1e-7))
        return xy, looks

    all_spots, all_looks = zip(*[spots_of(pictures[i]) for i in some])
    cv2.setRNGSeed(7)
    best = None
    tracks = _tracks(all_spots, all_looks, wide, high)
    for view in (65, 45, 80):
        got = _solve(all_spots, all_looks, wide, high, high / 2 / np.tan(np.radians(view / 2)), tracks)
        if got and (best is None or (len(got[0]), -got[4]) > (len(best[0]), -best[4])):
            best = got
        if best and len(best[0]) >= 0.9 * len(some) and best[4] < 1:
            break
    if not best or len(best[0]) < 0.6 * len(some):
        return None
    cams, points, counts, focal, off, of = best
    K = np.array([[focal, 0, 0], [0, focal, 0], [0, 0, 1.0]])
    good = counts >= 3
    known = sorted(cams)
    # The pictures in between: found from the spots around them.
    looks = np.zeros((len(points), 128), np.float32)
    for c in known:
        for s, k in of[c].items():
            looks[k] = all_looks[c][s]
    got = {some[c]: cams[c] for c in known}
    for i in range(len(pictures)):
        if i in got:
            continue
        use = np.array(sorted({k for c in sorted(known, key=lambda c: abs(some[c] - i))[:3] for k in of[c].values()}))
        xy, look = spots_of(pictures[i])
        m = _near(looks[use], look)
        if len(m) < 20:
            continue
        ok, rv, tv, inside = cv2.solvePnPRansac(points[use[m[:, 0]]], xy[m[:, 1]].astype(float), K, None, None, None, False, 1000, 3, 0.9999, None, cv2.SOLVEPNP_SQPNP)
        if ok and inside is not None and len(inside) >= 20:
            inside = inside.ravel()
            rv, tv = cv2.solvePnPRefineLM(points[use[m[inside, 0]]], xy[m[inside, 1]].astype(float), K, None, rv, tv)
            got[i] = np.concatenate([rv.ravel(), tv.ravel()])
    at = _believable(got)
    R = np.array([_spin(got[i][:3]) for i in at])
    centre = np.array([-r.T @ got[i][3:] for r, i in zip(R, at)])
    floor = _floor(points[good], centre, -R[:, 1])
    if floor:
        up, middle, _ = floor
        size = EYES / ((centre[0] - middle) @ up)
    else:
        up = -R[:, 1].mean(0)
        up /= np.linalg.norm(up)
        size = 1 / max(1e-9, np.linalg.norm(centre - centre[0], axis=1).max())
    ahead = R[0, 2] - (R[0, 2] @ up) * up
    ahead /= np.linalg.norm(ahead)
    right = np.cross(ahead, up)
    if right @ R[0, 0] < 0:
        right = -right
    axes = np.stack([right, up, ahead])
    eyes = []
    for r, c in zip(R, centre):
        x, y, z = axes @ (c - centre[0]) * size
        fx, fy, fz = axes @ r[2]
        yaw, pitch = np.arctan2(fx, fz), np.arcsin(np.clip(fy, -1, 1))
        side = axes @ r[0]
        level = np.array([np.cos(yaw), 0, -np.sin(yaw)])
        above = np.cross(level, [fx, fy, fz])
        above = above if above[1] > 0 else -above
        eyes.append([x, y, z, np.degrees(yaw), np.degrees(pitch), -np.degrees(np.arctan2(side @ above, side @ level))])
    eyes = np.array(eyes)
    # Half a hundredth of a head's width of trembling is the measuring, not the person.
    for k in range(6):
        eyes[:, k] = np.unwrap(eyes[:, k], period=360) if k > 2 else eyes[:, k]
        if len(eyes) > 6:
            eyes[1:-1, k] = np.median(np.stack([eyes[:-2, k], eyes[1:-1, k], eyes[2:, k]]), 0)
    eyes[:, 3] = np.degrees(np.unwrap(np.radians(eyes[:, 3])))
    full = np.stack([np.interp(np.arange(len(pictures)), at, eyes[:, k]) for k in range(6)], 1)
    return {
        "eyes": np.round(full, 3).tolist(), "off": round(off, 2), "view": round(float(np.degrees(2 * np.arctan(high / 2 / focal))), 1), "floor": bool(floor),
        "sure": round(len(at) / len(pictures) * (1 if off < 1.2 else 1.2 / off), 2), "spots": int(good.sum()),
    }
