"""Takes the background away from a picture or a film, so that whoever is in it can stand in a scene of the app.

Nothing is fetched for this, and nothing leaves the computer. There are three ways:
    plain    the background has one colour or a soft run of colours, as behind most drawings and on a green screen. What is like the edge of the
             picture goes, and the mixed points along the outline are worked out one by one, so that no pale line stays around it. The grey and
             white squares that stand for "transparent", and that many pictures from the internet have painted into them, count as plain too
    subject  somebody was found by the system of the Mac, see cut_out.swift. Here only the colours along the edge are put right
    marks    somebody has painted roughly over what belongs to it, or over what doesn't. The edge is searched from there (GrabCut), and only
             what hangs together with the painted places is changed

Reads as JSON on stdin:
    {ffmpeg, file, target, ways: ["plain", "subject"], inside, taken, subject}            a picture, by itself
    {ffmpeg, file, target, old, keep, away}                                               a picture, with marks. old: what came out until now, or null
    {ffmpeg, film: [arguments that open it], target, inside, rate}                        a film
        target  where the picture with transparency goes, or the film with it
        inside  whether places inside that look like the background go too, for example between an arm and the body. null: decide by the colour.
                In front of plain grey those go that have exactly its colour, because that is neither the white of an eye nor a light on metal
        taken   points in the places inside that somebody wants to have taken out, each as [x, y] in parts of the picture
        handle  whether it is a thing that can have a handle, not somebody with eyes: then the gap under it goes too
        subject  the mask of the Mac: white is what stands out
        keep, away  pictures in the size of the file or smaller. What isn't black in them was painted over
Prints one line of JSON: {way, share, holes, sides, inside} or {way: null, why}
    share   how much of the picture stays, from 0 to 1
    holes   the places inside that look like the background and were left as they are: [{x, y, size}], in parts of the picture
    sides   which sides of the picture it touches, because it goes on beyond them: "top", "right", "bottom", "left"
"""
import json
import os
import subprocess
import sys
from collections import deque
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np

SEARCHED = 1100  # so long is the picture in which an edge is searched. It is found again in the large one afterwards
WIDEST = 6  # an outline is never softer than this many points


# ---------- Reading and writing ----------
def picture_in(ffmpeg, file):
    """Blue, green, red and how solid each point is, all from 0 to 1."""
    read = subprocess.run([ffmpeg, "-v", "error", "-nostdin", "-i", file, "-frames:v", "1", "-vf", "format=rgba", "-c:v", "png", "-compression_level", "1", "-f", "image2pipe", "-"], stdout=subprocess.PIPE, check=True)
    whole = cv2.imdecode(np.frombuffer(read.stdout, np.uint8), cv2.IMREAD_UNCHANGED)
    if whole is None:
        raise SystemExit("That picture could not be read.")
    whole = whole.astype(np.float32) / 255
    return whole[:, :, :3], whole[:, :, 3]


def write(file, image, solid):
    whole = np.dstack([image, solid])
    cv2.imencode(".png", np.uint8(np.round(np.clip(whole, 0, 1) * 255)), [cv2.IMWRITE_PNG_COMPRESSION, 4])[1].tofile(file)


def lab(image):
    return cv2.cvtColor(image, cv2.COLOR_BGR2LAB)  # here a step of 1 is about the smallest that somebody sees


# ---------- A plain background ----------
def terms(x, y):
    return np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], axis=-1)


class Ground:
    """The colour of a plain background at every point, worked out from the edge of the picture. It may run softly from one colour into another."""

    def __init__(self, image):
        h, w = image.shape[:2]
        ring = max(2, round(min(h, w) * 0.012))
        ys, xs, side = [], [], []
        for n, (a, b, c, d) in enumerate([(0, ring, 0, w), (0, h, w - ring, w), (h - ring, h, 0, w), (0, h, 0, ring)]):
            y, x = np.mgrid[a:b, c:d]
            step = max(1, y.size // 2500)
            ys.append(y.ravel()[::step])
            xs.append(x.ravel()[::step])
            side.append(np.full(len(ys[-1]), n))
        y, x, self.side = (np.concatenate(v) for v in (ys, xs, side))
        self.at = terms(np.float32(x / w * 2 - 1), np.float32(y / h * 2 - 1))
        self.colours = image[y, x]
        self.seen = lab(self.colours[None])[0]
        # It begins with the colour that is there most often, and takes in whatever goes on from it softly.
        coarse = np.round(self.seen / 6).astype(np.int32)
        kinds, which, count = np.unique(coarse, axis=0, return_inverse=True, return_counts=True)
        first = np.median(self.seen[which.ravel() == np.argmax(count)], axis=0)
        near = np.linalg.norm(self.seen - first, axis=1) < 14
        self.fit = np.zeros((6, 3), np.float32)
        for many in (1, 3, 3, 6, 6):
            if near.sum() < 60:
                break
            fit = np.zeros((6, 3), np.float32)
            fit[:many] = np.linalg.lstsq(self.at[near][:, :many], self.colours[near], rcond=None)[0]
            off = self.off(fit)
            near = off < max(5, 3.5 * np.median(off[near]))
            self.fit = fit
        self.near = near
        self.share = float(near.mean())
        self.sides = [float(near[self.side == n].mean()) for n in range(4)]
        self.noise = float(np.median(self.off(self.fit)[near])) if near.any() else 99.0
        self.alike = float(np.clip(4.5 + 4 * self.noise, 6, 15))  # so far from it a colour still counts as the background
        middle = lab(np.clip(self.fit[:1], 0, 1)[None])[0, 0]
        self.strong = float(np.hypot(middle[1], middle[2])) > 42  # green, blue or pink as on a green screen, which nobody has in their eyes
        self.grey = not self.strong and 40 < float(np.clip(self.fit[0], 0, 1).mean()) * 255 < 240 and self.noise < 1  # neither the white nor the black of an eye

    def off(self, fit):
        return np.linalg.norm(self.seen - lab(np.clip(self.at @ fit, 0, 1)[None])[0], axis=1)

    @property
    def plain(self):
        # Somebody may stand on the lower edge or be cut off by a side. The rest of the edge has to be one colour.
        return self.share > 0.6 and sum(s > 0.9 for s in self.sides) >= 2

    def whole(self, h, w):
        y, x = np.mgrid[0:h, 0:w].astype(np.float32)
        return np.clip(terms(x / w * 2 - 1, y / h * 2 - 1) @ self.fit, 0, 1).astype(np.float32)


class Squares:
    """The two greys of a painted chessboard. How it goes on behind somebody doesn't matter, only which colour is right beside them."""

    strong = grey = False

    def __init__(self, image, edge):
        seen = edge.seen
        self.plain, self.noise, self.alike = False, 0.0, 9.0
        if np.median(np.hypot(seen[:, 1], seen[:, 2])) > 7:
            return
        cv2.setRNGSeed(7)
        _, which, middle = cv2.kmeans(np.ascontiguousarray(seen, np.float32), 2, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 0.05), 2, cv2.KMEANS_PP_CENTERS)
        off = np.linalg.norm(seen - middle[which.ravel()], axis=1)
        apart = float(np.linalg.norm(middle[0] - middle[1]))
        share = [float(((which.ravel() == n) & (off < 5)).mean()) for n in (0, 1)]
        # A sky above a street has two colours at the edge as well, but there each has its own part of it. Here they take turns.
        turns = [np.count_nonzero(np.diff(which.ravel()[edge.side == n])) for n in range(4)]
        self.plain = 3 < apart < 45 and min(share) > 0.25 and sum(share) > 0.75 and sum(t >= 6 for t in turns) >= 3
        self.middle = middle
        self.alike = max(5.0, 0.3 * apart)

    def off(self, image):
        """How far each point is from everything between the two greys."""
        seen, (a, b) = lab(image), self.middle
        along = np.clip(((seen - a) @ (b - a)) / np.dot(b - a, b - a), 0, 1)
        return np.linalg.norm(seen - a - along[:, :, None] * (b - a), axis=2)

    @staticmethod
    def behind(image, away):
        """The colour of the nearest point of the background."""
        _, which = cv2.distanceTransformWithLabels(np.uint8(~away), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        known = np.zeros((which.max() + 1, 3), np.float32)
        known[which[away]] = image[away]
        return known[which]


def touching(near, seeds):
    """What of near hangs together with the seeds."""
    _, marks = cv2.connectedComponents(np.uint8(near), connectivity=4)
    keep = np.zeros(marks.max() + 1, bool)
    keep[np.unique(marks[seeds & near])] = True
    keep[0] = False
    return keep[marks]


def rim(shape, ring=1):
    edge = np.zeros(shape, bool)
    edge[:ring] = edge[-ring:] = edge[:, :ring] = edge[:, -ring:] = True
    return edge


def off_plain(image, ground, inside=None, taken=(), handle=False):
    """How solid each point is and which colour it has without the background. Also the places inside that look like the background."""
    h, w = image.shape[:2]
    if isinstance(ground, Squares):
        behind, off = None, ground.off(image)
    else:
        behind = ground.whole(h, w)
        off = np.linalg.norm(lab(image) - lab(behind), axis=2)
    near = off < ground.alike
    away = touching(near, rim((h, w)))
    # Places inside that look the same. In white they can be the eyes of somebody, on a green screen they can't.
    _, marks, about, _ = cv2.connectedComponentsWithStats(np.uint8(near & ~away), connectivity=4)
    large = [n for n in np.flatnonzero(about[:, 4] > max(24, 0.00004 * h * w)) if n]
    if inside is None:
        inside = ground.strong
    out = set(large) if inside else {marks[min(h - 1, int(y * h)), min(w - 1, int(x * w))] for x, y in taken or ()} - {0}
    if not inside and ground.grey:
        out |= {n for n in large if same_grey(image, behind, marks, about[n], n)}
    if not inside and handle:
        out |= {n for n in large if under_a_handle(marks, about[n], n, away)}
    if out:
        away |= np.isin(marks, list(out))
    holes = [middle_of(marks == n, about[n], h, w) for n in sorted(set(large) - out, key=lambda n: -about[n, 4])[:12]]
    away = tidy(away, off, ground.alike)
    if behind is None:
        behind = ground.behind(image, cv2.erode(np.uint8(away), np.ones((3, 3), np.uint8)) > 0)
    solid, clean = outline(image, behind, off, away)
    if ground.strong:
        clean = no_shine(clean, behind, solid, away)
    return solid, clean, holes, bool(inside)


def same_grey(image, behind, marks, about, n):
    """Whether a place inside is exactly the grey of the background, without any shading. That is a gap, because nobody paints an eye like that."""
    x, y, wide, high = (int(v) for v in about[:4])
    part = slice(y, y + high), slice(x, x + wide)
    place = cv2.erode(np.uint8(np.pad(marks[part] == n, 1)), np.ones((3, 3), np.uint8))[1:-1, 1:-1] > 0
    if np.count_nonzero(place) < 60:
        return False
    off = np.abs(image[part][place] - behind[part][place]).max(axis=1) * 255
    return float(np.median(off)) < 2.3 and float(np.mean(off < 4.5)) > 0.75


def under_a_handle(marks, about, n, away):
    """Whether a place inside of a thing is the gap under its handle: right above it is one bar and then nothing, and the thing is narrower there than it is
    further down. A light label lies in the body of a thing, so it stays."""
    x, y, wide, high, size = (int(v) for v in about)
    rows = np.flatnonzero((~away).any(axis=1))
    top, tall = int(rows[0]), int(rows[-1] - rows[0]) + 1
    if y + high / 2 > top + 0.6 * tall or size < 0.002 * tall * tall:
        return False
    place = marks[y : y + high, x : x + wide] == n
    first = place.argmax(axis=0) + y
    bars = []
    for i in np.flatnonzero(place.any(axis=0)):
        nothing = np.flatnonzero(away[: first[i], x + i])
        bars.append(first[i] - 1 - nothing[-1] if len(nothing) else first[i])
    if np.mean(np.array(bars) < 0.22 * tall) < 0.8:
        return False
    # How wide the thing is in a row: from one end of what is there to the other, around the place, and at its widest.
    ends = np.diff(np.pad(np.int8(~away), ((0, 0), (1, 1))), axis=1)
    around, widest = [], 0
    for r in rows:
        a, b = np.flatnonzero(ends[r] == 1), np.flatnonzero(ends[r] == -1)
        widest = max(widest, int((b - a).max()))
        if y <= r < y + high:
            at = x + int(np.argmax(place[r - y]))
            around += [int(q - p) for p, q in zip(a, b) if p <= at < q]
    return bool(around) and float(np.median(around)) < 0.85 * widest


def middle_of(place, about, h, w):
    """A point well inside of a place, whatever its shape."""
    x, y, wide, high, size = (int(v) for v in about)
    deep = cv2.distanceTransform(np.uint8(np.pad(place[y : y + high, x : x + wide], 1)), cv2.DIST_L2, 5)
    dy, dx = np.unravel_index(int(np.argmax(deep)), deep.shape)
    return {"x": round((x + float(dx) - 0.5) / w, 4), "y": round((y + float(dy) - 0.5) / h, 4), "size": round(size / (h * w), 6)}


def tidy(away, off, alike):
    """Specks of noise in the background are not part of anybody, also not the grains that a JPG leaves close to an outline."""
    count, marks, about, _ = cv2.connectedComponentsWithStats(np.uint8(~away), connectivity=8)
    if count < 2:
        return away
    least = max(10, 0.0006 * about[1:, 4].max())
    small = about[:, 4] < least
    small[0] = False
    away = away | small[marks]
    faint = ~away & (cv2.distanceTransform(np.uint8(off < 2.5 * alike), cv2.DIST_L2, 5) > 2.5)
    _, marks, about, _ = cv2.connectedComponentsWithStats(np.uint8(faint), connectivity=8)
    small = about[:, 4] < least
    # Only right beside the background. Further inside it is the white of an eye or a light on metal.
    beside = np.zeros(len(about), bool)
    beside[np.unique(marks[cv2.dilate(np.uint8(away), np.ones((7, 7), np.uint8)) > 0])] = True
    small &= beside
    small[0] = False
    return away | small[marks]


def weighed(colours):
    """Most files keep the brightness of every point, but one colour for four of them. So the brightness is surer."""
    return cv2.cvtColor(np.ascontiguousarray(colours, np.float32).reshape(1, -1, 3), cv2.COLOR_BGR2YCrCb)[0] * np.float32([1, 0.5, 0.5])


def outline(image, behind, off, away):
    """The points along an outline are a mix of what is in front and what is behind. Both parts are worked out here."""
    solid = np.float32(~away)
    clean = image.copy()
    if not away.any() or away.all():
        return solid, clean
    h, w = away.shape
    seen = weighed(image).reshape(h, w, 3)
    deep = cv2.distanceTransform(np.uint8(~away), cv2.DIST_L2, 5)
    wide = softness(np.linalg.norm(seen - weighed(behind).reshape(h, w, 3), axis=2), deep)
    band = (deep > 0) & (deep <= wide + 0.5)
    ys, xs = np.nonzero(band)
    if not len(ys):
        return solid, clean
    here, back, mine = image[ys, xs], behind[ys, xs], deep[ys, xs]
    here_w, back_w = weighed(here), weighed(back)
    best = np.full(len(ys), np.inf, np.float32)
    part = np.ones(len(ys), np.float32)
    front = here.copy()

    def explain(who, other, other_w, extra):
        """Whether what is seen can be a mix of the background and this colour."""
        way = other_w - back_w[who]
        length = np.maximum((way * way).sum(axis=1), 1e-6)
        mix = np.clip(((here_w - back_w)[who] * way).sum(axis=1) / length, 0, 1)
        # A mixed point can be explained by another mixed one beside it, or by what is really in front. The stronger colour is the right one.
        wrong = np.linalg.norm((here_w - back_w)[who] - mix[:, None] * way, axis=1) + 0.06 * mix + np.where(length < 0.004, 0.2, 0) + extra
        better = wrong < best[who]
        who = who[better]
        best[who], part[who], front[who] = wrong[better], mix[better], other[better]

    reach = wide + 2
    for dy in range(-reach, reach + 1):
        for dx in range(-reach, reach + 1):
            far = np.hypot(dy, dx)
            if not 0 < far <= reach + 0.3:
                continue
            y, x = ys + dy, xs + dx
            ok = (y >= 0) & (y < h) & (x >= 0) & (x < w)
            y, x = np.clip(y, 0, h - 1), np.clip(x, 0, w - 1)
            # Only what lies further inside can say what the front looks like without the background.
            who = np.flatnonzero(ok & (deep[y, x] > np.maximum(mine + 0.6, min(wide, 2) + 0.4)))
            explain(who, image[y[who], x[who]], seen[y[who], x[who]], 0.004 * far)
    # In a fine line, such as a hair, no point is free of the background. The colours of everything else tell what it could be.
    fine = np.flatnonzero(cv2.dilate(deep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * reach + 1, 2 * reach + 1)))[ys, xs] <= wide + 1)
    for colour in main_colours(image, deep > wide + 1) if len(fine) else ():
        explain(fine, np.repeat(colour[None], len(fine), 0), np.repeat(weighed(colour), len(fine), 0), 0.012)
    # Without any of that, the strongest point beside it says how much of it is there.
    alone = ~np.isfinite(best)
    if alone.any():
        most = cv2.dilate(np.where(away, 0, off).astype(np.float32), np.ones((2 * wide + 1, 2 * wide + 1), np.uint8))[ys, xs]
        part[alone] = np.clip(off[ys, xs][alone] / np.maximum(most[alone], 1e-3), 0, 1)
    solid[ys, xs] = part
    # Behind the outline everything is solid, whatever its colour: the light comes through from outside, never from in between.
    through = touching(solid < 0.9, away)[ys, xs]
    part = np.where(through | (cv2.dilate(np.uint8(solid < 0.9) & np.uint8(touching(solid < 0.9, away)), np.ones((3, 3), np.uint8))[ys, xs] > 0), part, 1)
    solid[ys, xs] = part
    # The colour without the background. Where hardly anything is left of it, the one from further inside is surer.
    alone_colour = np.clip((here - (1 - part[:, None]) * back) / np.maximum(part[:, None], 1e-3), 0, 1)
    sure = np.clip((part - 0.5) / 0.45, 0, 1)[:, None]
    clean[ys, xs] = np.where(alone[:, None], alone_colour, sure * alone_colour + (1 - sure) * front)
    return solid, clean


def main_colours(image, where, many=12):
    """The colours that are mostly there."""
    some = image[where]
    if len(some) < 50:
        return []
    some = np.ascontiguousarray(some[:: max(1, len(some) // 6000)], np.float32)
    cv2.setRNGSeed(7)
    return cv2.kmeans(some, min(many, len(some)), None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 12, 0.005), 1, cv2.KMEANS_PP_CENTERS)[2]


def softness(off, deep):
    """How many points wide the outline is: 1 or 2 in a drawing, more in one that was made larger afterwards."""
    edge = (deep > 0) & (deep < 1.5)
    if edge.sum() < 20:
        return 2
    seen = np.where(deep > 0, off, 0).astype(np.float32)
    rises = [float(np.median(cv2.dilate(seen, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * k + 1, 2 * k + 1)))[edge])) for k in range(1, WIDEST + 3)]
    return next((k for k, r in enumerate(rises, 1) if r > 0.93 * rises[-1]), WIDEST) if rises[-1] > 0 else 2


def no_shine(clean, behind, solid, away):
    """A green screen shines on whoever stands in front of it. That is taken back close to the outline."""
    key = behind.reshape(-1, 3).mean(axis=0)
    strong = int(np.argmax(key))
    others = [n for n in range(3) if n != strong]
    if key[strong] - key[others].max() < 0.12:
        return clean  # pink or yellow: two colours at once, which can be a cheek just as well
    deep = cv2.distanceTransform(np.uint8(~away), cv2.DIST_L2, 5)
    much = np.clip(1 - deep / max(6, 0.012 * min(solid.shape)), 0, 1)
    most = clean[:, :, others].max(axis=2)
    clean[:, :, strong] -= np.maximum(clean[:, :, strong] - most, 0) * much
    return clean


def spread(clean, solid):
    """Points that can't be seen get the colour beside them, so nothing shines through when the picture is made smaller."""
    seen = np.float32(solid > 0.02)
    out = clean * seen[:, :, None]
    know = seen.copy()
    for _ in range(5):
        more = cv2.blur(out, (5, 5))
        much = cv2.blur(know, (5, 5))
        new = (know < 0.5) & (much > 0.01)
        out[new] = (more / np.maximum(much, 1e-3)[:, :, None])[new]
        know[new] = 1
    return out


# ---------- Any other background ----------
def edge_found(image, rough, sharp=1.0):
    """A rough mask gets the edge of what is really in the picture (guided filter). sharp: how many points one point of the mask stands for."""
    h, w = rough.shape
    size = max(2, round(max(h, w) / 320))
    grey = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    mean = lambda v: cv2.boxFilter(v, -1, (2 * size + 1, 2 * size + 1))  # noqa: E731
    a_mean, b_mean = mean(grey), mean(rough)
    varied = mean(grey * grey) - a_mean * a_mean
    bend = (mean(grey * rough) - a_mean * b_mean) / (varied + 1e-4)
    fine = np.clip((mean(bend) * grey + mean(b_mean - bend * a_mean) - 0.12) / 0.76, 0, 1)
    # Where there is nothing to be seen, as with something dark in front of something dark, the mask itself is the best that is known.
    own = cv2.GaussianBlur(rough, (0, 0), 0.7 * sharp)
    seen = np.clip(varied / 0.004, 0, 1)
    fine = seen * fine + (1 - seen) * own
    # It only decides close to the edge.
    sure = cv2.distanceTransform(np.uint8(rough > 0.5), cv2.DIST_L2, 5) > 2 * size
    none = cv2.distanceTransform(np.uint8(rough <= 0.5), cv2.DIST_L2, 5) > 2 * size
    return np.where(sure, 1, np.where(none, 0, fine)).astype(np.float32)


def drawn_line(grey, now):
    """How thick the dark line around a drawing is that is still missing, in points. 0 when it has none, or when it is there already."""
    h, w = now.shape
    most = max(4, round(0.014 * max(h, w)))
    soft = cv2.GaussianBlur(np.float32(now), (0, 0), 2)
    ys, xs = np.nonzero(now & (cv2.distanceTransform(np.uint8(now), cv2.DIST_L2, 5) < 1.5))
    if len(ys) < 80:
        return 0
    some = np.linspace(0, len(ys) - 1, min(len(ys), 2500)).astype(int)
    ys, xs = np.float32(ys[some]), np.float32(xs[some])
    dy, dx = (cv2.remap(cv2.Sobel(soft, cv2.CV_32F, a, 1 - a), xs[None], ys[None], cv2.INTER_LINEAR)[0] for a in (0, 1))
    long = np.maximum(np.hypot(dx, dy), 1e-6)
    far = np.arange(-6, most + 5, 0.5, np.float32)
    x, y = xs[:, None] - (dx / long)[:, None] * far, ys[:, None] - (dy / long)[:, None] * far
    there = (x.min(axis=1) >= 0) & (x.max(axis=1) < w - 1) & (y.min(axis=1) >= 0) & (y.max(axis=1) < h - 1)
    line = cv2.remap(grey, x[there], y[there], cv2.INTER_LINEAR)
    if len(line) < 60:
        return 0
    inner, outer = line[:, far < -3].max(axis=1), line[:, far > most + 1].min(axis=1)
    within = (far > -1) & (far <= most)
    dark = line[:, within].min(axis=1)
    # Only where the background is lighter than the line can be seen where it ends.
    clear = outer > np.maximum(dark, 0.02) + 0.1
    lined = clear & (dark < 0.36) & (inner > dark + 0.14)
    # Dark grass around a fence looks like a dark line at a few places. Around a drawing it can be seen along a good part of it.
    if clear.sum() < max(40, 0.15 * len(line)) or lined.sum() < 0.45 * clear.sum():
        return 0
    half = (dark + outer)[lined] / 2
    under = (line[lined][:, within] < half[:, None])[:, ::-1]
    ends = far[within][::-1][np.argmax(under, axis=1)]
    thick = float(np.median(ends))
    return thick if thick > 0.75 and float(np.mean(np.abs(ends - thick) < max(1.5, 0.45 * thick))) > 0.5 else 0


def without_behind(image, solid):
    """The colours along the edge without what was behind them (blur fusion, Forte 2021)."""
    clean = image
    for size in (max(31, round(max(solid.shape) / 14) | 1), 7):
        box = lambda v: cv2.blur(v, (size, size))  # noqa: E731, B023
        much = box(solid)[:, :, None]
        front = box(clean * solid[:, :, None]) / (much + 1e-4)
        back = box(image * (1 - solid[:, :, None])) / (1 - much + 1e-4)
        clean = np.clip(front + solid[:, :, None] * (image - solid[:, :, None] * front - (1 - solid[:, :, None]) * back), 0, 1)
    return np.where(solid[:, :, None] > 0.995, image, clean).astype(np.float32)


def fitted(file, h, w):
    if not file:
        return np.zeros((h, w), np.float32)
    seen = cv2.imdecode(np.fromfile(file, np.uint8), cv2.IMREAD_UNCHANGED)
    if seen is None:
        raise SystemExit("The marks could not be read.")
    if seen.ndim == 3:
        seen = seen[:, :, 3] if seen.shape[2] == 4 else seen.max(axis=2)
    return cv2.resize(seen.astype(np.float32) / np.iinfo(seen.dtype).max, (w, h), interpolation=cv2.INTER_AREA if seen.shape[0] > h else cv2.INTER_LINEAR)


def by_marks(image, old, keep, away):
    """Changes a mask where somebody has painted. old: None when there is none yet."""
    H, W = image.shape[:2]
    s = min(1, SEARCHED / max(H, W))
    h, w = max(8, round(H * s)), max(8, round(W * s))
    small = np.uint8(np.round(cv2.resize(image, (w, h), interpolation=cv2.INTER_AREA) * 255))
    size = lambda v: cv2.resize(v, (w, h), interpolation=cv2.INTER_AREA) > 0.35  # noqa: E731
    yes, no = size(keep), size(away)
    yes &= ~no
    # Nobody paints exactly. Only the middle of a broad stroke counts as sure, its sides are looked at like everything else.
    maybe, maybe_not, yes, no = yes, no, core(yes), core(no)
    if not (yes.any() or no.any()):
        return old if old is not None else np.zeros((H, W), np.float32)
    before = size(old) if old is not None else np.zeros((h, w), bool)
    # Only what is around the painted places is looked at, because there the colours of both sides are.
    ys, xs = np.nonzero(maybe | maybe_not)
    if old is None:
        top, bottom, left, right = 0, h, 0, w
    else:
        more = max(60, int(1.2 * max(np.ptp(ys), np.ptp(xs)) * 0.6))
        top, bottom, left, right = max(0, ys.min() - more), min(h, ys.max() + more), max(0, xs.min() - more), min(w, xs.max() + more)
    cut = np.s_[top:bottom, left:right]
    marks = np.where((before[cut] | maybe[cut]) & ~maybe_not[cut], cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    if old is None and not no.any():
        marks[rim(marks.shape, 2) & ~maybe[cut]] = cv2.GC_BGD  # what is at the edge of a picture is rarely part of somebody
    marks[yes[cut]] = cv2.GC_FGD
    marks[no[cut]] = cv2.GC_BGD
    front = np.isin(marks, (cv2.GC_FGD, cv2.GC_PR_FGD))
    if front.sum() > 12 and (~front).sum() > 12:
        cv2.setRNGSeed(7)
        cv2.grabCut(small[cut], marks, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    now = before.copy()
    now[cut] = np.isin(marks, (cv2.GC_FGD, cv2.GC_PR_FGD))
    grown = cv2.dilate(np.uint8(yes | no), np.ones((5, 5), np.uint8)) > 0
    if old is None:
        # Only what hangs together with the painted places. Thin bridges to something else are cut first.
        core_only = cv2.morphologyEx(np.uint8(now | yes), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) > 0
        core_only = cv2.dilate(np.uint8(touching(core_only | yes, yes)), np.ones((5, 5), np.uint8)) > 0
        now = filled(small, now & core_only | yes, no)
    else:
        # Somebody painted here and not elsewhere, so elsewhere everything stays.
        gained, lost = touching(now & ~before, grown), touching(before & ~now, grown)
        now = (before | (gained if yes.any() else False)) & ~(lost if no.any() else np.zeros_like(before))
        if yes.any():
            now |= filled(small, now, no) & (cv2.dilate(np.uint8(gained | yes), np.ones((9, 9), np.uint8)) > 0)
    now = (now | yes) & ~no
    if yes.any():
        grey = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
        new = now if old is None else (now & ~before) | yes
        thick = drawn_line(grey, new)
        if thick:
            ring = cv2.distanceTransform(np.uint8(~new), cv2.DIST_L2, 5)
            shade = float(np.median(grey[(ring > 0) & (ring <= max(1, thick / 2))]))
            now |= (ring > 0) & (ring <= thick + 0.2) & (grey < shade + 0.14) & ~no
            now |= filled(small, now, no) & (ring < 3 * thick + 3)
    fresh = edge_found(image, cv2.resize(np.float32(now), (W, H), interpolation=cv2.INTER_LINEAR), 1 / s)
    if old is None:
        return fresh
    # Where nothing has changed, the edge stays exactly what it was.
    changed = cv2.dilate(np.uint8(now != before), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    much = cv2.GaussianBlur(cv2.resize(np.float32(changed), (W, H), interpolation=cv2.INTER_LINEAR), (0, 0), max(1, 2 / s))
    return np.clip(old + (fresh - old) * np.clip(much * 1.6, 0, 1), 0, 1)


def core(painted):
    """The middle of what was painted. A fine brush is meant exactly."""
    deep = cv2.distanceTransform(np.uint8(painted), cv2.DIST_L2, 5)
    wide = float(deep.max())
    return painted if wide < 7 else deep > 0.5 * wide


def filled(small, now, no):
    """Holes with colours that the background doesn't have are eyes, teeth, buttons and dark lines, so they belong to it. Where the background
    shows through, as between an arm and the body, and where somebody has painted over it, it stays open."""
    _, marks, about, _ = cv2.connectedComponentsWithStats(np.uint8(~now), connectivity=4)
    outside = set(np.unique(marks[rim(now.shape)])) | set(np.unique(marks[no])) | {0}
    holes = [n for n in range(1, len(about)) if n not in outside]
    if not holes:
        return now
    fill = {n for n in holes if about[n, 4] < 0.002 * now.sum()}
    behind = main_colours(np.float32(small) / 255, np.isin(marks, list(outside - {0})) & ~now, 24)
    if len(behind):
        there = lab(np.ascontiguousarray(behind, np.float32)[None])[0]
        for n in set(holes) - fill:
            x, y, wide, high = about[n, :4]
            spot = np.s_[y : y + high, x : x + wide]
            seen = lab(np.float32(small[spot][marks[spot] == n][None]) / 255)[0][::3]
            alike = np.min(np.linalg.norm(seen[:, None] - there[None], axis=2), axis=1) < 13
            if alike.mean() < 0.5:
                fill.add(n)
    return now | np.isin(marks, list(fill))


# ---------- What was asked for ----------
def sides_of(solid):
    seen = solid > 0.5
    return [name for name, line in (("top", seen[0]), ("right", seen[:, -1]), ("bottom", seen[-1]), ("left", seen[:, 0])) if line.mean() > 0.01]


def tell(way, solid, holes=(), inside=False):
    return {"way": way, "share": round(float(solid.mean()), 4), "holes": list(holes), "sides": sides_of(solid), "inside": inside}


def with_marks(job, image):
    h, w = image.shape[:2]
    before, old = picture_in(job["ffmpeg"], job["old"]) if job.get("old") else (None, None)
    solid = by_marks(image, old, fitted(job.get("keep"), h, w), fitted(job.get("away"), h, w))
    clean = without_behind(image, solid)
    ground = Ground(image)
    if ground.plain:
        # In front of one colour the outline can be worked out exactly, wherever it differs from that colour.
        behind = ground.whole(h, w)
        off = np.linalg.norm(lab(image) - lab(behind), axis=2)
        exact, colours = outline(image, behind, off, solid < 0.5)
        differs = off > 1.5 * ground.alike
        solid, clean = np.where(differs, exact, solid), np.where(differs[:, :, None], colours, clean)
    if old is not None:
        # What was right until now stays as it was, to the point.
        same = np.abs(solid - old) < 0.02
        solid, clean = np.where(same, old, solid), np.where((same & (old > 0))[:, :, None], before, clean)
    return solid.astype(np.float32), clean.astype(np.float32), tell("marks", solid)


def one_picture(job):
    image, own = picture_in(job["ffmpeg"], job["file"])
    h, w = own.shape
    said = None
    if job.get("keep") or job.get("away"):
        solid, clean, said = with_marks(job, image)
    else:
        for way in job["ways"]:
            if way == "plain":
                ground = Ground(image)
                if not ground.plain:
                    ground = Squares(image, ground)
                if ground.plain:
                    solid, clean, holes, inside = off_plain(image, ground, job.get("inside"), job.get("taken"), job.get("handle"))
                    said = tell("plain", solid, holes, inside)
            if way == "subject" and job.get("subject"):
                solid = fitted(job["subject"], h, w)
                clean, said = without_behind(image, solid), tell("subject", solid)
            if said and 0.002 < said["share"] < 0.985:
                break
            said = None
        if not said:
            return {"way": None, "why": "The background is not plain."}
    solid = np.minimum(solid, own)
    write(job["target"], spread(clean, solid), solid)
    return said


def one_film(job):
    reader = subprocess.Popen([job["ffmpeg"], "-v", "error", "-nostdin", *job["film"], "-an", "-c:v", "bmp", "-pix_fmt", "bgr24", "-f", "image2pipe", "-"], stdout=subprocess.PIPE)
    writer, fit, told, waiting = None, None, [], deque()

    def one(image, ground):
        solid, clean, holes, inside = off_plain(image, ground, job.get("inside"))
        return np.uint8(np.round(np.clip(np.dstack([spread(clean, solid), solid]), 0, 1) * 255)), tell("plain", solid, holes, inside)

    def out():
        nonlocal writer
        whole, said = waiting.popleft().result()
        told.append(said)
        if writer is None:
            writer = subprocess.Popen([job["ffmpeg"], "-y", "-v", "error", "-nostdin", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", f"{whole.shape[1]}x{whole.shape[0]}", "-r", str(job.get("rate") or 24), "-i", "-", "-c:v", "png", "-pix_fmt", "rgba", "-compression_level", "3", "-f", "mov", job["target"]], stdin=subprocess.PIPE)
        writer.stdin.write(whole.tobytes())

    cv2.setNumThreads(1)  # several pictures at once are faster than each one on all cores
    with ThreadPoolExecutor(min(6, max(2, (os.cpu_count() or 4) - 2))) as pool:
        try:
            while True:
                head = reader.stdout.read(6)
                if len(head) < 6:
                    break
                image = cv2.imdecode(np.frombuffer(head + reader.stdout.read(int.from_bytes(head[2:6], "little") - 6), np.uint8), cv2.IMREAD_COLOR)
                image = image.astype(np.float32) / 255
                ground = Ground(image)
                if not ground.plain and fit is None:
                    return {"way": None, "why": "The background is not plain."}
                # The light behind somebody changes slowly, and one odd picture must not make everything flicker.
                fit = ground.fit if fit is None else fit + (ground.fit - fit) * (0.35 if ground.plain else 0)
                ground.fit = fit
                waiting.append(pool.submit(one, image, ground))
                if len(waiting) > 8:
                    out()
            while waiting:
                out()
        finally:
            reader.stdout.close()
            reader.wait()
            if writer:
                writer.stdin.close()
                if writer.wait():
                    raise SystemExit("The film could not be written.")
    if not told:
        raise SystemExit("There are no pictures in that film.")
    share = sum(t["share"] for t in told) / len(told)
    if not 0.002 < share < 0.985:
        return {"way": None, "why": "Nothing stands in front of that background."}
    return {"way": "plain", "share": round(share, 4), "holes": max((t["holes"] for t in told), key=len), "sides": sorted({x for t in told for x in t["sides"]}), "inside": told[0]["inside"], "pictures": len(told)}


if __name__ == "__main__":
    asked = json.load(sys.stdin)
    print(json.dumps(one_film(asked) if asked.get("film") else one_picture(asked)))
