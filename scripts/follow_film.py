"""Works out how the camera of a film moves, picture by picture, so that whoever somebody puts into the film stays in their place in it. Film people
call that match moving. It follows small spots of the film from picture to picture, and solves for one place and one way of the camera that fit all of
them. What moves by itself doesn't fit, and is left out. No model and no download, only OpenCV and numpy.

Reads JSON on stdin:
    list, pictures   the two files in which the app keeps the pictures of a film, see keepMovement in src/imports.js
    horizon          where the ground seems to end in its first picture, 0 at the top and 1 at the bottom
    view             how much the lens is thought to see from top to bottom, in degrees, or null
and prints a line {"at": 0..1} after every step, and at last {"count", "takes": [...]}, one take for every part of the film without a cut:
    from, to    its first and its last picture
    kind        "way" when the camera goes somewhere, "turns" when it only turns, "still" when it doesn't move, null when nobody can tell
    eyes        for every picture [right, up, ahead, yaw, pitch, roll], in metres and degrees, as eyesAt in public/composite/moves.js gives them. The
                metres are right when the eyes are EYES above the ground in the first picture
    view        how much the lens sees from top to bottom, in degrees
    horizon     where the ground ends in the first picture
    ground      whether the ground was found in the film, or only guessed from the horizon that came in
    off         [half of the spots, nine tenths of them]: how far they are from where they should be, in thousandths of the longer side of the picture
    fits        how many of the spots stand still in that place, 0 to 1
"""
import json
import os
import sys

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")  # many small sums: more of them at once only get into each other's way
import cv2  # noqa: E402
import numpy as np  # noqa: E402

EYES = 1.6  # metres above the ground
LONG = 960  # points of the longer side of the picture in which the spots are looked for
LENS = 0.74  # how long a usual lens is, in diagonals of the picture. That is about 32 mm on a photo camera
PRIOR = 0.3  # how much that counts for each spot in a picture, against what the film itself says
GROUND = 12.0  # and how much the guess where the ground is, in the same points
LEAST = 12  # pictures. Nothing is worked out for less


# ---------- Spots ----------
def followed(pictures, most=700, every=6, tell=lambda k: None):
    """The same spots through all pictures. Gives the takes, each (first picture, last picture, where[spot, picture] from the middle of the
    picture, with nan where it isn't seen)."""
    high, wide = pictures[0].shape
    loose = dict(winSize=(21, 21), maxLevel=4, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 30, 0.01))
    exact = dict(winSize=(17, 17), maxLevel=1, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 40, 0.005), flags=cv2.OPTFLOW_USE_INITIAL_FLOW)
    cols, rows = max(4, round(wide / 90)), max(4, round(high / 90))
    want = max(2, int(np.ceil(most / (cols * rows))))
    takes, seen, begins = [], [], 0
    live, looks = np.empty(0, int), np.empty(0, int)  # the spots that are followed now, and in which picture each looks as it should
    before = 0.0  # what gone() said about the picture before

    def find(i):
        """New spots wherever there are too few."""
        nonlocal live, looks
        here = np.array([seen[k][i] for k in live], np.float32).reshape(-1, 2)
        clear = cv2.cornerMinEigenVal(pictures[i], 7, ksize=3)
        free = np.zeros((high, wide), np.uint8)
        free[9:-9, 9:-9] = 1
        for x, y in here:
            cv2.circle(free, (int(x), int(y)), 11, 0, -1)
        clear = np.where((clear >= cv2.dilate(clear, np.ones((9, 9)))) & (free > 0), clear, 0)
        new = []
        for r in range(rows):
            for c in range(cols):
                y0, y1, x0, x1 = r * high // rows, (r + 1) * high // rows, c * wide // cols, (c + 1) * wide // cols
                need = want - ((here[:, 0] >= x0) & (here[:, 0] < x1) & (here[:, 1] >= y0) & (here[:, 1] < y1)).sum()
                part = clear[y0:y1, x0:x1].ravel()
                for q in np.argsort(part)[::-1][: max(0, need)]:
                    if part[q] < 2e-5:
                        break
                    new.append((float(x0 + q % (x1 - x0)), float(y0 + q // (x1 - x0))))
        seen.extend({i: xy} for xy in new)
        live = np.concatenate([live, np.arange(len(seen) - len(new), len(seen))]).astype(int)
        looks = np.concatenate([looks, np.full(len(new), i)]).astype(int)

    def ends(last):
        nonlocal seen, live, looks
        where = np.full((len(seen), last - begins + 1, 2), np.nan)
        for k, s in enumerate(seen):
            at = list(s)
            where[k, np.array(at) - begins] = np.array([s[j] for j in at])
        takes.append((begins, last, where[(~np.isnan(where[:, :, 0])).sum(1) >= 4] - np.array([(wide - 1) / 2, (high - 1) / 2])))
        seen, live, looks = [], np.empty(0, int), np.empty(0, int)

    def step(a, b, at):
        """Where these spots of one picture are in another one, and whether that is sure."""
        there, ok, _ = cv2.calcOpticalFlowPyrLK(pictures[a], pictures[b], at, None, **loose)
        back, again, _ = cv2.calcOpticalFlowPyrLK(pictures[b], pictures[a], there, at.copy(), flags=cv2.OPTFLOW_USE_INITIAL_FLOW, **loose)
        there = there.reshape(-1, 2)
        good = (ok.ravel() == 1) & (again.ravel() == 1) & (np.linalg.norm((back - at).reshape(-1, 2), axis=1) < 0.6)
        return there, good & (there[:, 0] > 8) & (there[:, 1] > 8) & (there[:, 0] < wide - 9) & (there[:, 1] < high - 9)

    def gone(at, good):
        """In how much of the picture nearly all spots are lost at once."""
        part = (np.clip(at[:, 0] * 6 // wide, 0, 5) + 6 * np.clip(at[:, 1] * 8 // high, 0, 7)).astype(int)
        many, left = np.bincount(part, minlength=48), np.bincount(part, good, 48)
        there = many >= 3
        return float((left[there] < 0.2 * many[there]).mean()) if there.sum() >= 8 else 0.0

    def goes_on(i):
        """Whether the pictures go on calmly from here."""
        fresh = cv2.goodFeaturesToTrack(pictures[i], 200, 0.01, 12)
        return i + 1 >= len(pictures) or (fresh is not None and step(i, i + 1, fresh)[1].mean() > 0.6)

    find(0)
    for i in range(1, len(pictures)):
        a = np.array([seen[k][i - 1] for k in live], np.float32).reshape(-1, 1, 2)
        good = np.zeros(len(a), bool)
        if len(a):
            b, good = step(i - 1, i, a)
        # Another shot begins: hardly anything is where it was. Or a camera jumps within the same place, and then only what is far away stays, from one
        # picture to the next, while everything was calm before and is calm again. When somebody walks through the picture, that takes longer.
        lost = gone(a.reshape(-1, 2), good) if len(a) else 0.0
        if len(a) >= 40 and (good.sum() < 0.12 * len(a) or (lost > 0.4 and before < 0.12 and goes_on(i))):
            ends(i - 1)
            begins, before = i, 0.0
            find(i)
            continue
        before = lost
        if len(a):
            # Every spot is compared with how it looked at first, so that nothing drifts away little by little.
            for r in np.unique(looks[good]):
                at = np.nonzero(good & (looks == r))[0]
                if r == i - 1:
                    continue
                was = np.array([seen[live[k]][r] for k in at], np.float32).reshape(-1, 1, 2)
                p, ok, _ = cv2.calcOpticalFlowPyrLK(pictures[r], pictures[i], was, b[at].reshape(-1, 1, 2).copy(), **exact)
                q, again, _ = cv2.calcOpticalFlowPyrLK(pictures[i], pictures[r], p, was.copy(), **exact)
                p = p.reshape(-1, 2)
                same = (ok.ravel() == 1) & (again.ravel() == 1) & (np.linalg.norm((q - was).reshape(-1, 2), axis=1) < 0.25) & (np.linalg.norm(p - b[at], axis=1) < 1.2)
                b[at[same]] = p[same]
                for k in at[~same]:  # from here on with a later picture of it
                    later = [j for j in seen[live[k]] if (j - begins) % every == 0 and j > r]
                    looks[k] = later[-1] if later else i - 1
            for k, xy in zip(live[good], b[good]):
                seen[k][i] = (float(xy[0]), float(xy[1]))
            live, looks = live[good], looks[good]
        if (i - begins) % every == 0:
            find(i)
        tell(i / len(pictures))
    ends(len(pictures) - 1)
    return takes


def pick(where, wide, high, most, every=4, least=4):
    """The spots that say the most: those that are seen for long, and in every picture some in every part of it."""
    there = ~np.isnan(where[:, :, 0])
    long = there.sum(1)
    taken = np.zeros(len(where), bool)
    for each in (1, 2, 3, 4, 6, 8):
        for i in range(0, where.shape[1], every):
            at = np.nonzero(there[:, i] & (long >= least))[0]
            part = np.clip(((where[at, i, 0] / wide + 0.5) * 6).astype(int), 0, 5) + 6 * np.clip(((where[at, i, 1] / high + 0.5) * 10).astype(int), 0, 9)
            for q in np.unique(part):
                here = at[part == q]
                need = each - taken[here].sum()
                if need > 0:
                    free = here[~taken[here]]
                    taken[free[np.argsort(-long[free])[:need]]] = True
        if taken.sum() > most:
            break
    return np.nonzero(taken)[0]


def rows_of(where):
    """Rows of picture, spot, x, y."""
    p, c = np.nonzero(~np.isnan(where[:, :, 0]))
    return np.stack([c, p, where[p, c, 0], where[p, c, 1]], 1)


# ---------- One place, and the way through it ----------
# A camera is a turn R and a place t, as OpenCV has them: x to the right, y down, z ahead. A spot has four numbers, so that it can be endlessly far away.
def turn(v):
    """Turns around some axes, as long as their angle, many at once."""
    v = np.asarray(v, float).reshape(-1, 3)
    a = np.linalg.norm(v, axis=1)
    k = v / np.maximum(a, 1e-12)[:, None]
    K = np.zeros((len(v), 3, 3))
    K[:, 0, 1], K[:, 0, 2], K[:, 1, 0], K[:, 1, 2], K[:, 2, 0], K[:, 2, 1] = -k[:, 2], k[:, 1], k[:, 2], -k[:, 0], -k[:, 1], k[:, 0]
    return np.eye(3) + np.sin(a)[:, None, None] * K + (1 - np.cos(a))[:, None, None] * (K @ K)


def between(a, b):
    """The angle between two turns, in degrees."""
    return np.degrees(np.arccos(np.clip((np.trace(a @ b.T) - 1) / 2, -1, 1)))


def summed(rows, count, values):
    """The sums of all values that belong to the same one."""
    flat = values.reshape(len(values), -1)
    return np.stack([np.bincount(rows, flat[:, k], count) for k in range(flat.shape[1])], 1).reshape((count, *values.shape[1:]))


def adjust(R, t, X, f, obs, rounds=12, turns=False, free=True, usual=None, scale=0.7, hold=0, ground=None):
    """Moves the cameras, the spots and the length of the lens a little, again and again, until every spot lands where it was seen. obs: rows_of(...).
    turns: the camera only turns. free: the lens may change. hold: the camera that stays where it is. ground: (spots, which way is up): these should
    better lie on the ground, which only counts where nothing else says how far away they are. Gives them all, and how far each row is off."""
    c, p, seen = obs[:, 0].astype(int), obs[:, 1].astype(int), obs[:, 2:]
    cams, spots, usual = len(R), len(X), usual or f
    prior = PRIOR * len(obs) if free else 0
    X = X / np.linalg.norm(X, axis=1)[:, None]

    def off(R, t, X, f):
        v = np.einsum("nij,nj->ni", R[c], X[p, :3])
        q = v + t[c] * X[p, 3:]
        z = np.where(np.abs(q[:, 2]) < 1e-9, 1e-9, q[:, 2])
        lies = GROUND * (X[ground[0]] @ np.append(ground[1], EYES)) if ground else np.zeros(0)
        r = f * q[:, :2] / z[:, None] - seen
        cost = np.where(z > 0, np.log1p((r**2).sum(1) / scale**2), 12.0).sum() + np.log1p(lies**2).sum() + prior * np.log(f / usual) ** 2
        return v, q, z, r, lies, cost

    now, damp, size = off(R, t, X, f), 1e-4, 6 * cams + 1
    for _ in range(rounds):
        v, q, z, r, lies, cost = now
        w = np.where(z > 0, 1 / (1 + (r**2).sum(1) / scale**2), 0) / scale**2
        # How each row changes with its camera (A), with its spot (B) and with the lens (L).
        dq = np.zeros((len(c), 2, 3))
        dq[:, 0, 0] = dq[:, 1, 1] = f / z
        dq[:, 0, 2], dq[:, 1, 2] = -f * q[:, 0] / z**2, -f * q[:, 1] / z**2
        spun = np.zeros((len(c), 3, 3))
        spun[:, 0, 1], spun[:, 0, 2], spun[:, 1, 0], spun[:, 1, 2], spun[:, 2, 0], spun[:, 2, 1] = v[:, 2], -v[:, 1], -v[:, 2], v[:, 0], v[:, 1], -v[:, 0]
        A = np.concatenate([dq @ spun, dq * (0 if turns else X[p, 3][:, None, None])], 2)
        # Three directions in which the four numbers of a spot can change, at right angles to them and to each other.
        U = np.linalg.svd(X[:, None, :])[2][:, 1:].transpose(0, 2, 1)
        if turns:
            U = np.zeros((spots, 4, 3))
            U[:, :3, :2] = np.linalg.svd(X[:, None, :3])[2][:, 1:].transpose(0, 2, 1)
        B = dq @ np.einsum("nij,njk->nik", np.concatenate([R, t[:, :, None]], 2)[c], U[p])
        L = q[:, :2] / z[:, None] * free
        wA, wB = A * w[:, None, None], B * w[:, None, None]
        Hc, gc, Hl = summed(c, cams, np.einsum("nki,nkj->nij", wA, A)), summed(c, cams, np.einsum("nki,nk->ni", wA, r)), summed(c, cams, np.einsum("nki,nk->ni", wA, L))
        Hp, gp, Wl = summed(p, spots, np.einsum("nki,nkj->nij", wB, B)), summed(p, spots, np.einsum("nki,nk->ni", wB, r)), summed(p, spots, np.einsum("nki,nk->ni", wB, L))
        if ground:
            g, k = GROUND * np.einsum("i,pik->pk", np.append(ground[1], EYES), U[ground[0]]), 1 / (1 + lies**2)
            Hp[ground[0]] += np.einsum("p,pi,pj->pij", k, g, g)
            gp[ground[0]] += (k * lies)[:, None] * g
        W = np.zeros((cams, 6, spots, 3))
        W[c, :, p, :] = np.einsum("nki,nkj->nij", wA, B)
        W = np.concatenate([W.reshape(6 * cams, spots, 3), Wl[None]])
        H, g = np.zeros((size, size)), np.append(gc.ravel(), (w[:, None] * L * r).sum() + 2 * prior * np.log(f / usual) / f)
        for k in range(cams):
            H[6 * k : 6 * k + 6, 6 * k : 6 * k + 6] = Hc[k]
        H[-1, :-1] = H[:-1, -1] = Hl.ravel()
        H[-1, -1] = (w[:, None] * L * L).sum() + 2 * prior / f**2 if free else 1
        fixed = [*range(6 * hold, 6 * hold + 6), *([] if free else [size - 1]), *([6 * k + m for k in range(cams) for m in (3, 4, 5)] if turns else [])]
        while True:
            away = np.linalg.inv(Hp + np.einsum("pii->pi", Hp)[:, :, None] * np.eye(3) * damp + np.eye(3) * 1e-9)
            Z = np.einsum("apk,pkl->apl", W, np.linalg.cholesky((away + away.transpose(0, 2, 1)) / 2))
            Z = Z.reshape(size, -1)
            S = H + np.diag(np.diag(H) * damp + 1e-9) - Z @ Z.T
            s = g - np.einsum("apk,pk->a", W, np.einsum("pkl,pl->pk", away, gp))
            S[fixed, :], S[:, fixed], s[fixed] = 0, 0, 0
            S[fixed, fixed] = 1
            step = np.linalg.solve(S, -s)
            move = -np.einsum("pij,pj->pi", away, gp + np.einsum("apk,a->pk", W, step))
            each = step[:-1].reshape(-1, 6)
            X1 = X + np.einsum("pij,pj->pi", U, move)
            tried = turn(each[:, :3]) @ R, t + each[:, 3:], X1 / np.linalg.norm(X1, axis=1)[:, None], f + step[-1]
            new = off(*tried) if tried[3] > 0 else None
            if new and new[5] < cost:
                break
            damp *= 6
            if damp > 1e5:
                return R, t, X, f, np.linalg.norm(r, axis=1), z
        (R, t, X, f), now, damp = tried, new, max(damp / 4, 1e-9)
        if cost - new[5] < cost * 1e-5:
            break
    return R, t, X, f, np.linalg.norm(now[3], axis=1), now[2]


def stand(R, t, X, f, obs, rounds=8, scale=0.7):
    """Only the cameras, each by itself, with spots that stay where they are."""
    c, p, seen = obs[:, 0].astype(int), obs[:, 1].astype(int), obs[:, 2:]
    for _ in range(rounds):
        v = np.einsum("nij,nj->ni", R[c], X[p, :3])
        q = v + t[c] * X[p, 3:]
        z = np.where(q[:, 2] < 1e-9, 1e-9, q[:, 2])
        r = f * q[:, :2] / z[:, None] - seen
        w = np.where(q[:, 2] > 0, 1 / (1 + (r**2).sum(1) / scale**2), 0)
        dq = np.zeros((len(c), 2, 3))
        dq[:, 0, 0] = dq[:, 1, 1] = f / z
        dq[:, 0, 2], dq[:, 1, 2] = -f * q[:, 0] / z**2, -f * q[:, 1] / z**2
        spun = np.zeros((len(c), 3, 3))
        spun[:, 0, 1], spun[:, 0, 2], spun[:, 1, 0], spun[:, 1, 2], spun[:, 2, 0], spun[:, 2, 1] = v[:, 2], -v[:, 1], -v[:, 2], v[:, 0], v[:, 1], -v[:, 0]
        A = np.concatenate([dq @ spun, dq * X[p, 3][:, None, None]], 2)
        H, g = summed(c, len(R), np.einsum("n,nki,nkj->nij", w, A, A)), summed(c, len(R), np.einsum("n,nki,nk->ni", w, A, r))
        H += np.einsum("nii->ni", H)[:, :, None] * np.eye(6) * 1e-6 + np.eye(6) * 1e-9
        step = -np.linalg.solve(H, g[:, :, None])[:, :, 0]
        R, t = turn(step[:, :3]) @ R, t + step[:, 3:]
    return R, t


def in_space(where, R, t, f, most=14):
    """Where spots are, from all pictures whose camera is known."""
    P, out = np.concatenate([R, t[:, :, None]], 2), np.zeros((len(where), 4))
    for k, w in enumerate(where):
        at = np.nonzero(~np.isnan(w[:, 0]))[0]
        at = at[np.unique(np.round(np.linspace(0, len(at) - 1, min(len(at), most))).astype(int))]
        x, y = (w[at] / f).T
        X = np.linalg.svd(np.concatenate([x[:, None] * P[at, 2] - P[at, 0], y[:, None] * P[at, 2] - P[at, 1]]))[2][-1]
        out[k] = X if (P[at] @ X)[:, 2].sum() > 0 else -X
    return out


def misses(where, R, t, X, f):
    """How far every spot is in every picture from where it was seen, nan where it wasn't."""
    q = np.einsum("nij,kj->kni", R, X[:, :3]) + X[:, None, 3:] * t[None]
    z = np.maximum(q[:, :, 2], 1e-9)
    r = np.linalg.norm(f * q[:, :, :2] / z[:, :, None] - where, axis=2)
    return np.where((q[:, :, 2] <= 1e-9) & ~np.isnan(where[:, :, 0]), 999.0, r)


def middles(r):
    """The middle one of every row, without what is nan."""
    r = np.sort(r, 1)
    n = (~np.isnan(r)).sum(1)
    return np.where(n > 0, r[np.arange(len(r)), np.maximum(0, n - 1) // 2], 999.0)


# ---------- Different ways to begin ----------
def only_turns(where, f, wide, high):
    """The camera as if it only turned. Gives its turn in every picture, the lens, and how far the spots are off then."""
    n = where.shape[1]
    rays = np.concatenate([where / f, np.ones((*where.shape[:2], 1))], 2)
    rays /= np.linalg.norm(rays, axis=2)[:, :, None]
    R = [np.eye(3)]
    for i in range(1, n):
        ok = ~np.isnan(where[:, i - 1, 0]) & ~np.isnan(where[:, i, 0])
        a, b, w, M = rays[ok, i - 1], rays[ok, i], np.ones(ok.sum()), np.eye(3)
        for _ in range(6 if len(a) >= 8 else 0):
            U, _, V = np.linalg.svd((b * w[:, None]).T @ a)
            M = U @ np.diag([1, 1, np.linalg.det(U @ V)]) @ V
            e = np.linalg.norm(b - a @ M.T, axis=1) * f
            w = 1 / (1 + (e / max(0.3, np.median(e))) ** 2)
        R.append(M @ R[-1])
    R = np.array(R)
    some = np.unique(np.round(np.linspace(0, n - 1, min(n, 60))).astype(int))
    use = pick(where[:, some], wide, high, 600, 2, 2)
    part = where[np.ix_(use, some)]
    X = np.zeros((len(use), 4))
    X[:, :3] = np.nansum(np.einsum("nji,knj->kni", R[some], rays[np.ix_(use, some)]), 1)
    r, _, _, lens, off, _ = adjust(R[some], np.zeros((len(some), 3)), X, f, rows_of(part), 12, turns=True)
    # The pictures in between: what was worked out for their neighbours, and the small rest from one to the next.
    full = R.copy()
    for a, b, ra, rb in zip(some, some[1:], r, r[1:]):
        rest = cv2.Rodrigues(rb @ (R[b] @ R[a].T @ ra).T)[0].ravel()
        for i in range(a, b + 1):
            full[i] = turn(rest * (i - a) / max(1, b - a))[0] @ R[i] @ R[a].T @ ra
    return full, lens, off


def travels(where, R, ups, f):
    """Whether the camera goes somewhere. When it only turns, the closest ground stays where the turns put it, also while something drives by further
    away. None when too little of the ground is seen to tell."""
    n, there, calm = where.shape[1], ~np.isnan(where[:, :, 0]), []
    rays = np.concatenate([where / f, np.ones((*where.shape[:2], 1))], 2)
    rays /= np.linalg.norm(rays, axis=2)[:, :, None]
    low = np.where(there, np.einsum("kni,ni->kn", np.nan_to_num(rays), -ups), 0)
    fixed = np.einsum("nji,knj->kni", R, rays)
    for i in range(0, n, 2):
        for gap in (24, 12, 6):
            both = np.nonzero((low[:, i] > 0.14) & there[:, i + gap])[0] if i + gap < n else []
            if len(both) < 20:
                continue
            both = both[low[both, i] >= np.percentile(low[both, i], 60)]
            off = np.linalg.norm(fixed[both, i] - fixed[both, i + gap], axis=1) * f
            near = off < 3
            calm.append(near.mean() > 0.2 and (off[near] < 0.5).mean() > 0.85)
            break
    return None if len(calm) < 3 else bool(np.mean(calm) < 0.88)


def that_say_most(where, most=44, far=26, long=10):
    """Some pictures, closer together where the camera moves fast."""
    n, out = where.shape[1], [0]
    for i in range(1, n):
        had = ~np.isnan(where[:, out[-1], 0])
        both = had & ~np.isnan(where[:, i, 0])
        moved = np.median(np.linalg.norm(where[both, i] - where[both, out[-1]], axis=1)) if both.any() else 1e9
        if both.sum() < 0.72 * had.sum() or moved > far or i - out[-1] >= long:
            out.append(i)
    while len(out) > most:
        out = out[::2]
    return np.array(out if out[-1] == n - 1 else [*out, n - 1])


def agree(R, t, a, b, f):
    """How many spots could be where both pictures show them, for one way between the two."""
    a, b = [np.column_stack([v / f, np.ones(len(v))]) for v in (a, b)]
    E = np.array([[0, -t[2], t[1]], [t[2], 0, -t[0]], [-t[1], t[0], 0]]) @ R
    l, m = a @ E.T, b @ E
    return int((np.abs((b * l).sum(1)) / np.sqrt((l[:, :2] ** 2).sum(1) + (m[:, :2] ** 2).sum(1) + 1e-15) * f < 1).sum())


def beginnings(where, f, most=5):
    """Pairs of pictures that show the place from two sides, and in only one way. Where the ground is all that is seen, there are always two ways that
    explain it, so such pairs come last. The best ones of every part of the film take turns, because one of them may still lead astray."""
    K, n, found = np.array([[f, 0, 0], [0, f, 0], [0, 0, 1.0]]), where.shape[1], []
    there = ~np.isnan(where[:, :, 0])
    for i in range(n):
        for j in [i + gap for gap in (2, 3, 5, 8, 12, 17) if i + gap < n]:
            both = there[:, i] & there[:, j]
            if both.sum() < 40:
                break
            a, b = where[both, i].astype(np.float64), where[both, j].astype(np.float64)
            cv2.setRNGSeed(5)
            E, ok = cv2.findEssentialMat(a, b, K, cv2.USAC_MAGSAC, 0.999, 1.0, 1000)
            if E is None or E.shape != (3, 3):
                continue
            good, R, t, ok, X = cv2.recoverPose(E, a, b, K, distanceThresh=1e5, mask=ok)
            ok, t = ok.ravel() > 0, t.ravel()
            if good < max(30, 0.5 * both.sum()):
                continue
            X = (X[:3] / np.where(np.abs(X[3]) < 1e-12, 1e-12, X[3])).T[ok]
            to = X + R.T @ t
            angle = np.degrees(np.arccos(np.clip((X * to).sum(1) / np.linalg.norm(X, axis=1) / np.linalg.norm(to, axis=1), -1, 1)))
            wide = np.percentile(angle, 75)  # what is near says more than the far hills
            if wide < 0.6:
                continue
            other = 0
            H, _ = cv2.findHomography(a, b, cv2.USAC_MAGSAC, 1.5, None, 1000)
            for r, s in zip(*cv2.decomposeHomographyMat(H, K)[1:3]) if H is not None else ():
                if np.linalg.norm(s) > 1e-6 and between(r, R) > 2:
                    other = max(other, agree(r, s.ravel() / np.linalg.norm(s), a, b, f))
            alone = max(0.02, 1 - other / max(1, agree(R, t, a, b, f)))
            found.append((min(wide, 8) * np.sqrt(good) * good / both.sum() * alone, i, j, R, t))
    parts = [sorted((v for v in found if q <= (v[1] + v[2]) / 2 / n * 5 < q + 1), key=lambda v: -v[0]) for q in range(5)]
    return [v[1:] for k in range(2) for v in sorted((one[k] for one in parts if len(one) > k), key=lambda v: -v[0])][:most]


def built(where, f, begin, up=None):
    """The cameras of some pictures, one after the other. begin: two pictures and the way between them, or one alone, and then up says which way is up
    in it: the ground is where the horizon says, and everything above it is far away."""
    i, j, R0, t0 = begin
    n, there, usual = where.shape[1], ~np.isnan(where[:, :, 0]), f
    R, t, known = np.tile(np.eye(3), (n, 1, 1)), np.zeros((n, 3)), [i]
    X, have, low = np.zeros((len(where), 4)), np.zeros(len(where), bool), np.zeros(len(where), bool)
    if j is None:
        at = np.nonzero(there[:, i])[0]
        d = np.column_stack([where[at, i] / f, np.ones(len(at))])
        d /= np.linalg.norm(d, axis=1)[:, None]
        X[at] = np.column_stack([d, np.maximum(d @ -up / EYES, 1 / 40)])
        have[at], low[at] = True, d @ -up > 0.05
    else:
        known.append(j)
        R[j], t[j] = R0, t0

    def more():
        cams = np.array(sorted(known))
        new = np.nonzero(~have & (there[:, cams].sum(1) >= 2))[0]
        if len(new):
            # Only what stands still in the place as it is known so far. Otherwise something large that drives by would take the camera along.
            X[new] = in_space(where[np.ix_(new, cams)], R[cams], t[cams], f)
            have[new] = middles(misses(where[np.ix_(new, cams)], R[cams], t[cams], X[new], f)) < 2.5

    def fit(rounds, free):
        nonlocal f
        cams = np.array(sorted(known))
        use = np.nonzero(have & (there[:, cams].sum(1) >= 2))[0]
        obs = rows_of(where[np.ix_(use, cams)])
        R[cams], t[cams], X[use], f, off, _ = adjust(R[cams], t[cams], X[use], f, obs, rounds, free=free, usual=usual, scale=1.0, hold=int(np.nonzero(cams == i)[0][0]), ground=(np.nonzero(low[use])[0], up) if j is None else None)
        # A spot that fits badly is worked out from the start again.
        q = obs[:, 1].astype(int)
        have[use[np.bincount(q, off > 3, len(use)) > 0.4 * np.bincount(q, minlength=len(use))]] = False
        return off

    off, tries = np.full(1, 99.0), {}
    if j is not None:
        more()
        off = fit(10, False)
    while len(known) < n:
        good = have & (np.abs(X[:, 3]) > 1e-12)
        ready = [(min(abs(k - c) for c in known), -int((good & there[:, k]).sum()), k) for k in range(n) if k not in known and tries.get(k, 0) < 2]
        ready = sorted(v for v in ready if v[1] <= -12)
        if not ready:
            break
        k = ready[0][2]
        see = np.nonzero(good & there[:, k])[0]
        K = np.array([[f, 0, 0], [0, f, 0], [0, 0, 1.0]])
        P = X[see, :3] / np.where(np.abs(X[see, 3]) < 1e-5, 1e-5, X[see, 3])[:, None]
        at = where[see, k].astype(np.float64)
        cv2.setRNGSeed(5)
        ok, rv, tv, inside = cv2.solvePnPRansac(P, at, K, None, None, None, False, 400, 3.0, 0.999, None, cv2.SOLVEPNP_SQPNP)
        if not ok or inside is None or len(inside) < max(10, 0.35 * len(see)):
            tries[k] = tries.get(k, 0) + 1
            continue
        inside = inside.ravel()
        rv, tv = cv2.solvePnPRefineLM(P[inside], at[inside], K, None, rv, tv)
        R[k], t[k] = cv2.Rodrigues(rv)[0], tv.ravel()
        known.append(k)
        more()
        if len(known) <= 6 or len(known) % 4 == 0:
            off = fit(5, len(known) >= 5)
    if len(known) > 1:
        for _ in range(2):
            more()
            off = fit(12, len(known) >= 5)
    # fits: how much of what was seen stands still in that place.
    cams = np.array(sorted(known))
    seen = there[:, cams].sum(1)
    fits = middles(misses(where[:, cams], R[cams], t[cams], X, f)) < 2
    return dict(known=cams, R=R, t=t, f=f, X=X, have=have, off=float(np.percentile(off, 80)), fits=float((seen * (fits & have)).sum() / max(1, seen.sum())), up=up if j is None else None, middle=i)


def solved(where, f, wide, high, ups, tell=lambda k: None):
    """The way of the camera in some of the pictures, when it moved far enough for that. ups: which way is up in every picture, as good as it can be
    told so far. Gives those pictures, the spots that were used, and what was found."""
    some = that_say_most(where)
    use = pick(where[:, some], wide, high, 420, 1, 3)
    part, best = where[np.ix_(use, some)], None
    ways = beginnings(part, f)
    for k, begin in enumerate([*ways, None]):
        # When nothing else worked: from one picture, and the horizon in it.
        middle = len(some) // 2
        got = built(part, f, begin or (middle, None, None, None), None if begin else ups[some[middle]])
        got["all"] = len(got["known"]) == len(some)
        got["worth"] = got["fits"] * len(got["known"]) / len(some) / (0.3 + got["off"])
        twice = best and got["all"] and abs(got["worth"] / best["worth"] - 1) < 0.03
        if not best or got["worth"] > best["worth"] * (1.0 if begin else 1.15):
            best = got
        tell((k + 1) / (len(ways) + 1))
        # Good enough, or the same from another beginning.
        if twice or (got["all"] and got["off"] < 0.7 and got["fits"] > 0.75):
            break
    return some, use, best


def whole(where, some, use, got, wide, high, most=1300, cameras=170):
    """The same for every picture, from what some of them showed. Gives turns, places, the lens, the spots that stand still, and how far they are off."""
    n, f = where.shape[1], got["f"]
    K = np.array([[f, 0, 0], [0, f, 0], [0, 0, 1.0]])
    fine = got["have"] & (np.abs(got["X"][:, 3]) > 1e-12)
    known, P = use[fine], got["X"][fine]
    P = P[:, :3] / np.where(np.abs(P[:, 3]) < 1e-5, 1e-5, P[:, 3])[:, None]
    R, t, there = np.tile(np.eye(3), (n, 1, 1)), np.zeros((n, 3)), np.zeros(n, bool)
    at = some[got["known"]]
    R[at], t[at], there[at] = got["R"][got["known"]], got["t"][got["known"]], True
    for i in np.nonzero(~there)[0]:
        see = ~np.isnan(where[known, i, 0])
        if see.sum() < 8:
            continue
        near = at[np.argmin(np.abs(at - i))]
        cv2.setRNGSeed(5)
        ok, rv, tv, inside = cv2.solvePnPRansac(P[see], where[known[see], i], K, None, cv2.Rodrigues(R[near])[0], t[near].reshape(3, 1).copy(), True, 200, 3.0, 0.999, None, cv2.SOLVEPNP_ITERATIVE)
        if ok and inside is not None and len(inside) >= 8:
            R[i], t[i], there[i] = cv2.Rodrigues(rv)[0], tv.ravel(), True
    R, t = joined(R, t, there)
    # With all spots, in as many pictures as fit into one calculation. The others follow from the spots.
    every = int(np.ceil(n / cameras))
    part = np.unique([*range(0, n, every), n - 1])
    use = pick(where[:, part], wide, high, most)
    X = in_space(where[np.ix_(use, part)], R[part], t[part], f)
    X /= np.linalg.norm(X, axis=1)[:, None]
    hold, ground = 0, lambda which: None
    if got["up"] is not None:
        hold = int(np.argmin(np.abs(part - some[got["middle"]])))
        d = X[:, :3] / np.maximum(np.linalg.norm(X[:, :3], axis=1), 1e-9)[:, None]
        ground = lambda which: (np.nonzero(d[which] @ -got["up"] > 0.05)[0], got["up"])
    # What moves by itself, and what was followed wrongly, must not take the camera along: first with what fits already, then with all that fits then.
    off = middles(misses(where[np.ix_(use, part)], R[part], t[part], X, f))
    good = off < max(2.5, 4 * np.median(off))
    R[part], t[part], X[good], f, _, _ = adjust(R[part], t[part], X[good], f, rows_of(where[np.ix_(use[good], part)]), 14, hold=hold, ground=ground(good))
    X[~good] = in_space(where[np.ix_(use[~good], part)], R[part], t[part], f)
    off = middles(misses(where[np.ix_(use, part)], R[part], t[part], X, f))
    good = off < max(1.0, 3 * np.median(off[good]))
    obs = rows_of(where[np.ix_(use[good], part)])
    R[part], t[part], X, f, off, z = adjust(R[part], t[part], X[good], f, obs, 10, hold=hold, usual=f, ground=ground(good))
    if every > 1:
        rest = np.setdiff1d(np.arange(n), part)
        for i in rest:
            k = part[np.argmin(np.abs(part - i))]
            R[i], t[i] = R[k], t[k]
        R[rest], t[rest] = stand(R[rest], t[rest], X, f, rows_of(where[np.ix_(use[good], rest)]))
    # A picture with hardly any spots in it lies between its neighbours.
    count = (~np.isnan(where[use[good], :, 0])).sum(0)
    R, t = joined(R, t, count >= min(12, count.max()))
    return dict(R=R, t=t, X=X, f=f, off=off, low=np.bincount(obs[:, 1].astype(int), obs[:, 3] > 0.04 * high, len(X)) / np.maximum(1, np.bincount(obs[:, 1].astype(int), minlength=len(X))), fits=float(good.mean()), up=got["up"], hold=int(part[hold]))


def joined(R, t, known):
    """What is missing lies between what is known on both sides of it."""
    R, t, at = R.copy(), t.copy(), np.nonzero(known)[0]
    for i in np.nonzero(~known)[0] if len(at) else ():
        a, b = at[at < i][-1:], at[at > i][:1]
        if len(a) and len(b):
            k = (i - a[0]) / (b[0] - a[0])
            R[i] = turn(cv2.Rodrigues(R[b[0]] @ R[a[0]].T)[0].ravel() * k)[0] @ R[a[0]]
            t[i] = -R[i] @ ((1 - k) * -R[a[0]].T @ t[a[0]] + k * -R[b[0]].T @ t[b[0]])
        else:
            j = (a if len(a) else b)[0]
            R[i], t[i] = R[j], t[j]
    return R, t


# ---------- The ground ----------
def ground_of(X, R, t, low):
    """The plane in which most of the spots lie that are seen low in the picture, below the eyes. Gives its upward direction and how far below the first
    eyes it is, or None. low: how often each spot is in the lower half."""
    centres, up = -np.einsum("nji,nj->ni", R, t), -R[:, 1].mean(0)
    up /= np.linalg.norm(up)
    near = (X[:, 3] > 1e-9) & (low > 0.5)
    if near.sum() < 12:
        return None
    P = X[near, :3] / X[near, 3:]
    far = np.linalg.norm(P[:, None] - centres[None, :: max(1, len(centres) // 12)], axis=2).min(1)
    keep = far < 3 * np.percentile(far, 70)
    P, far, best, rng = P[keep], far[keep], (0, None), np.random.default_rng(1)
    for _ in range(4000):
        a, b, c = P[rng.choice(len(P), 3, replace=False)]
        m = np.cross(b - a, c - a)
        if np.linalg.norm(m) < 1e-12:
            continue
        m /= np.linalg.norm(m) * (1 if m @ up > 0 else -1)
        high = (centres - a) @ m
        # Nobody holds a camera that far askew, and nobody gets more than twice as tall on the way.
        if m @ up < 0.6 or high.min() <= 0 or high.max() > 2.5 * high.min():
            continue
        level = np.median(high)
        fits = np.abs((P - a) @ m) < 0.02 * level + 0.006 * far
        score = (fits * np.minimum(1, 3 * level / far)).sum()
        if score > best[0]:
            best = (score, (m, level, fits))
    if not best[1] or best[1][2].sum() < 12 or best[1][2].mean() < 0.22:
        return None
    m, level, fits = best[1]
    middle, w = P[fits].mean(0), 1 / (0.02 * level + 0.006 * far[fits])
    q = np.linalg.svd((P[fits] - middle) * w[:, None])[2][2]
    q *= 1 if q @ m > 0 else -1
    return q, float((centres[0] - middle) @ q)


def below(X, R, t, low, up):
    """How far below the first eyes the ground is, when it is known which way is up: where most of the spots are equally low."""
    first, near = -R[0].T @ t[0], (X[:, 3] > 1e-9) & (low > 0.4)
    if near.sum() < 6:
        return None
    away = X[near, :3] / X[near, 3:] - first
    down = -(away @ up)
    down = down[down > 0.12 * np.linalg.norm(away, axis=1)]
    if len(down) < 6:
        return None
    return float(max(np.sort(down), key=lambda h: ((down > 0.92 * h) & (down < 1.08 * h)).sum()))


def eyes_of(R, t, up, below):
    """The way in the words of the app: metres to the right, up and ahead of the first picture, and degrees."""
    centres, up = -np.einsum("nji,nj->ni", R, t), up / np.linalg.norm(up)
    ahead = R[0, 2] - (R[0, 2] @ up) * up
    ahead /= np.linalg.norm(ahead)
    axes = np.stack([np.cross(ahead, up) * (1 if np.cross(ahead, up) @ R[0, 0] > 0 else -1), up, ahead])
    out = []
    for r, c in zip(R, centres):
        x, y, z = axes @ (c - centres[0]) * (EYES / below)
        fx, fy, fz = axes @ r[2]
        yaw, side = np.arctan2(fx, fz), axes @ r[0]
        level = np.array([np.cos(yaw), 0, -np.sin(yaw)])
        above = np.cross(level, [fx, fy, fz])
        above *= 1 if above[1] > 0 else -1
        out.append([x, y, z, np.degrees(yaw), np.degrees(np.arcsin(np.clip(fy, -1, 1))), -np.degrees(np.arctan2(side @ above, side @ level))])
    out = np.array(out)
    out[:, 3] = np.degrees(np.unwrap(np.radians(out[:, 3])))
    return out


# ---------- One take ----------
def take_of(where, wide, high, horizon, view, tell=lambda k: None):
    n, f = where.shape[1], high / 2 / np.tan(np.radians(view / 2)) if view else LENS * np.hypot(wide, high)
    lens = lambda f: round(float(np.degrees(2 * np.arctan(high / 2 / f))), 2)
    if len(where) < 30:
        return dict(kind=None)
    # Which way is up in the first picture, as far as the horizon tells it. y goes down.
    level = lambda f: (lambda a: np.array([0, -np.cos(a), -np.sin(a)]))(np.arctan2((0.5 - horizon) * high, f))
    said = lambda kind, R, t, f, up, down, off, ground, fits: dict(
        kind=kind, eyes=[[round(float(v), 4) for v in e] for e in eyes_of(R, t, up, down)], view=lens(f), ground=ground, off=[round(float(np.percentile(off, q)) / max(wide, high) * 1000, 3) for q in (50, 90)], fits=round(fits, 2),
        horizon=round(float(0.5 + f * np.tan(np.arcsin(np.clip(R[0][2] @ up / np.linalg.norm(up), -1, 1))) / high), 4))
    moved = np.nanmax(np.linalg.norm(where - np.nanmedian(where, 1)[:, None], axis=2), 1)
    if np.percentile(moved, 85) < 0.5:
        return said("still", np.tile(np.eye(3), (n, 1, 1)), np.zeros((n, 3)), f, level(f), EYES, moved, False, float((moved < 1).mean()))
    turned, long, off = only_turns(where, f, wide, high)
    hardly = max(np.radians(between(r, np.eye(3))) for r in turned) * f < 0.6
    alone = said("still" if hardly else "turns", np.tile(np.eye(3), (n, 1, 1)) if hardly else turned, np.zeros((n, 3)), long, level(long), EYES, off, False, float((off < 1).mean()))
    ups = np.einsum("nij,j->ni", turned, level(f))
    goes = travels(where, turned, ups, long)
    if goes is False or (goes is None and np.percentile(off, 85) < 0.6):
        return alone
    tell(0.2)
    some, use, got = solved(where, f, wide, high, ups, lambda k: tell(0.2 + 0.5 * k))
    if len(got["known"]) < 0.8 * len(some) or got["off"] > 2.5:
        return alone if np.percentile(off, 75) < 2 else dict(kind=None)
    all_ = whole(where, some, use, got, wide, high)
    tell(0.95)
    R, t, X = all_["R"], all_["t"], all_["X"]
    found = ground_of(X, R, t, all_["low"])
    if found:
        up, down = found
    else:
        # In the picture in which it began the guess is as good as it was, otherwise in the first one.
        up = R[all_["hold"]].T @ all_["up"] if all_["up"] is not None else R[0].T @ level(all_["f"])
        down = below(X, R, t, all_["low"], up) or (EYES if all_["up"] is not None else float(np.linalg.norm(np.diff(-np.einsum("nji,nj->ni", R, t), axis=0), axis=1).sum() / max(1, n / 24)))
    out = said("way", R, t, all_["f"], up, down, all_["off"], bool(found), all_["fits"])
    # No camera jumps. When it seems to, then the film does, or something else is wrong.
    steps = np.linalg.norm(np.diff(np.array(out["eyes"])[:, :3], axis=0), axis=1)
    return dict(kind=None) if steps.max() > max(0.35, 12 * np.median(steps)) else out


def pictures_of(list_, file):
    said = json.load(open(list_))
    s = min(1, LONG / max(said["width"], said["height"]))
    size = round(said["width"] * s), round(said["height"] * s)
    with open(file, "rb") as f:
        for at, bytes_, _ in said["frames"]:
            f.seek(at)
            yield cv2.resize(cv2.imdecode(np.frombuffer(f.read(bytes_), np.uint8), cv2.IMREAD_GRAYSCALE), size, interpolation=cv2.INTER_AREA)


if __name__ == "__main__":
    job = json.load(sys.stdin)
    cv2.setNumThreads(2)
    tell = lambda k: print(json.dumps({"at": round(min(1, k), 3)}), flush=True)
    grey = list(pictures_of(job["list"], job["pictures"]))
    takes = followed(grey, tell=lambda k: tell(0.35 * k))
    high, wide = grey[0].shape
    out, done = [], 0
    for first, last, where in takes:
        long = last - first + 1
        one = take_of(where, wide, high, job.get("horizon", 0.44), job.get("view"), lambda k: tell(0.35 + 0.65 * (done + k * long) / len(grey))) if long >= LEAST else dict(kind=None)
        out.append({"from": first, "to": last, **one})
        done += long
    print(json.dumps({"count": len(grey), "takes": out}))
