"""Finds whatever is named in a picture, with OWLv2: it gives every place in the picture a number for how well the words fit it. Of a thing the app
only needs the best one. Of people, animals and figures it needs all, to count who is there. The words are cut into the pieces that the network
knows, as CLIP does it."""
import json
import re

import cv2
import numpy as np

from pictures import network, pictures

SIZE, MOST = 960, 16  # what the network takes: the size of a picture, and how many pieces a name may have
KNOWS = 0.3  # how well the words for somebody's own thing have to fit somewhere, before it counts that they don't fit in a scene
# Whom it looks for when it counts who is in a picture. Somebody's own character may be anything, so there are words for people, for animals and for
# figures that are drawn or built. With these words it was counted, see COUNTED in src/sight/index.js.
BEINGS = ["a person", "a man", "a woman", "a cat", "an animal", "a cartoon character", "a robot", "a toy figure"]
LEAST, SAME = 0.1, 0.5  # what fits worse is not told, and of two places that share so much of both, only the better one
# In a first-person video the viewer's own hands, sleeves and knees are in the picture, and they look a little like somebody. A place that one of these
# words fits at least half as well as the best of the words above is not somebody else. In 191 pictures hands and knees were at 0.66 or more,
# and whole figures at 0.34 at most, so it made no difference where between 0.35 and 0.6 the limit is.
VIEWER, OWN = ["a hand", "a hand holding something", "a person's legs"], 0.5
PIECES = re.compile(r"'s|'t|'re|'ve|'m|'ll|'d|[^\W\d_]+|\d|[^\s\w]+|_+", re.I)


class Words:
    def __init__(self, file):
        with open(file, encoding="utf-8") as f:
            model = json.load(f)["model"]
        self.number = model["vocab"]
        self.order = {tuple(m.split(" ") if isinstance(m, str) else m): i for i, m in enumerate(model["merges"])}
        plain = [*range(33, 127), *range(161, 173), *range(174, 256)]
        self.letter = {**{b: chr(b) for b in plain}, **{b: chr(256 + n) for n, b in enumerate(b for b in range(256) if b not in plain)}}

    def pieces(self, text):
        found = []
        for word in PIECES.findall(" ".join(text.lower().split())):
            parts = [self.letter[b] for b in word.encode("utf-8")]
            parts[-1] += "</w>"
            while len(parts) > 1:
                first = min(range(len(parts) - 1), key=lambda i: self.order.get((parts[i], parts[i + 1]), 1e9))
                pair = (parts[first], parts[first + 1])
                if pair not in self.order:
                    break
                i, joined = 0, []
                while i < len(parts):
                    both = i + 1 < len(parts) and (parts[i], parts[i + 1]) == pair
                    joined.append(parts[i] + parts[i + 1] if both else parts[i])
                    i += 2 if both else 1
                parts = joined
            found += [self.number[p] for p in parts if p in self.number]
        return [self.number["<|startoftext|>"], *found[:MOST - 2], self.number["<|endoftext|>"]]


class Things:
    def __init__(self, model, words):
        self.net, self.words = network(model), Words(words)

    def fit(self, image, names):
        """How well each name fits each place in the picture, 0 to 1, as [place][name], and where the places are, as [x, y, w, h]."""
        side = max(image.shape[:2])
        whole = np.full((side, side, 3), 128, np.uint8)
        whole[:image.shape[0], :image.shape[1]] = image
        x = cv2.resize(whole, (SIZE, SIZE), interpolation=cv2.INTER_AREA if side > SIZE else cv2.INTER_CUBIC)[:, :, ::-1].astype(np.float32) / 255
        x = (x - np.float32([0.48145466, 0.4578275, 0.40821073])) / np.float32([0.26862954, 0.26130258, 0.27577711])
        pieces = [self.words.pieces(f"a photo of {name}") for name in names]
        self.net.setInput(np.array([p + [0] * (MOST - len(p)) for p in pieces], np.int64), "input_ids")
        self.net.setInput(np.array([[1] * len(p) + [0] * (MOST - len(p)) for p in pieces], np.int64), "attention_mask")
        self.net.setInput(x.transpose(2, 0, 1)[None], "pixel_values")
        fits, places = self.net.forward(["logits", "pred_boxes"])
        middle, size = places[0, :, :2] * side, places[0, :, 2:] * side
        return 1 / (1 + np.exp(-fits[0])), np.concatenate([middle - size / 2, size], 1)

    def find(self, image, names):
        """For every name how well the best place in the picture fits it, 0 to 1, and where that is as [x, y, w, h]."""
        much, places = self.fit(image, names)
        best = much.argmax(0)
        return [(float(much[at, i]), [float(v) for v in places[at]]) for i, at in enumerate(best)]

    def look(self, image, names):
        """The same, only how well, and everybody who is in the picture, see who_is."""
        much, places = self.fit(image, [*names, *BEINGS, *VIEWER])
        return [float(v) for v in much[:, :len(names)].max(0)], who_is(much[:, len(names):], places, image.shape)


def who_is(much, places, shape):
    """Everybody in a picture, whoever fits best first: [[how well, x, y, w, h, what it is]], where as shares of the picture. Nobody is in it twice because
    two places or two words fit them, and the viewer's own hands and legs are not in it. much: how well BEINGS, and after them VIEWER, fit each place."""
    height, width = shape[:2]
    beings, viewer = much[:, :len(BEINGS)], much[:, len(BEINGS):]
    best, seen, others = beings.max(1), [], []
    for i in np.argsort(-best):
        if best[i] < LEAST or len(others) == 12:
            break
        if all(shared(places[i], k) < SAME for k in seen):
            seen.append(places[i])  # the viewer's own hand takes its place as well, so that nothing else is seen in the same one
            if viewer[i].max(initial=0) < OWN * best[i]:
                others.append(i)
    share = lambda i: (best[i], places[i][0] / width, places[i][1] / height, places[i][2] / width, places[i][3] / height)
    return [[round(float(v), 3) for v in share(i)] + [BEINGS[int(beings[i].argmax())].split(" ", 1)[1]] for i in others]


def shared(a, b):
    """How much of the place that both take up together belongs to both."""
    wide, high = min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]), min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1])
    both = max(0, wide) * max(0, high)
    return both / (a[2] * a[3] + b[2] * b[3] - both + 1e-9)


def look(finder, ffmpeg, clips, moments, own):
    """Goes through all clips and gives (id, {"found": for every name how well it fits in each of the moments, [[0.71, 0.65, 0.12], ...]}). When a clip has
    the picture that it began with ("first"), also {"beings": [who is in that picture, and then in each of the moments]}, see who_is.

    own: {name: {"says": words for it, "picture": what somebody gave of it, "seen": how well it fitted in other scenes of the video before}}, for things
    that somebody named themselves. Nobody else may know that name, and the picture may be an icon that the network doesn't know. So such a thing
    only counts when it was found somewhere: in its own picture or in any scene. Otherwise there is None in its place."""
    def through(clip):
        says = [own[name]["says"] if name in own else [name] for name in clip["things"]]
        found, beings, first = [[] for _ in says], [], clip.get("first")
        if first:
            beings.append(next(finder.look(image, [])[1] for _, image in pictures(ffmpeg, first)))
        for share in [None] if clip.get("still") else moments:
            for _, image in pictures(ffmpeg, clip["file"], at=None if share is None else clip["seconds"] * share):
                names = [w for words in says for w in words]
                if first:
                    fits, who = finder.look(image, names)
                    beings.append(who)
                else:
                    fits = [much for much, _ in finder.find(image, names)]
                fits = iter(fits)
                for i, words in enumerate(says):
                    found[i].append(round(max(next(fits) for _ in words), 3))
        return found, {"beings": beings} if first else {}

    waiting, known = [], {name: o.get("seen") or 0 for name, o in own.items()}
    for clip in clips:
        try:
            found, more = through(clip)
        except Exception as err:
            yield clip["id"], {"failed": str(err)[:300]}
            continue
        for name, those in zip(clip["things"], found):
            if name in known:
                known[name] = max([known[name], *those])
        if any(name in own for name in clip["things"]):
            waiting.append((clip, found, more))
        else:
            yield clip["id"], {"found": found, **more}
    for name in {name for clip, _, _ in waiting for name in clip["things"] if name in own and known[name] < KNOWS}:
        for _, image in pictures(ffmpeg, own[name]["picture"]):
            known[name] = max([known[name], *(much for much, _ in finder.find(image, own[name]["says"]))])
    for clip, found, more in waiting:
        yield clip["id"], {"found": [those if known.get(name, 1) >= KNOWS else None for name, those in zip(clip["things"], found)], **more}
