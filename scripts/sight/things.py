"""Finds whatever is named in a picture, with OWLv2: it gives every place in the picture a number for how well the words fit it. The app only
needs the best one. The words are cut into the pieces that the network knows, as CLIP does it."""
import json
import re

import cv2
import numpy as np

from pictures import network, pictures

SIZE, MOST = 960, 16  # what the network takes: the size of a picture, and how many pieces a name may have
KNOWS = 0.3  # how well the words for somebody's own thing have to fit somewhere, before it counts that they don't fit in a scene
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

    def find(self, image, names):
        """For every name how well the best place in the picture fits it, 0 to 1, and where that is as [x, y, w, h]."""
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
        found = []
        for i in range(len(names)):
            best = int(fits[0, :, i].argmax())
            cx, cy, w, h = places[0, best] * side
            found.append((float(1 / (1 + np.exp(-fits[0, best, i]))), [float(v) for v in (cx - w / 2, cy - h / 2, w, h)]))
        return found


def look(finder, ffmpeg, clips, moments, own):
    """Goes through all clips and gives (id, {"found": for every name how well it fits in each of the moments, [[0.71, 0.65, 0.12], ...]}).

    own: {name: {"says": words for it, "picture": what somebody gave of it, "seen": how well it fitted in other scenes of the video before}}, for things
    that somebody named themselves. Nobody else may know that name, and the picture may be an icon that the network doesn't know. So such a thing
    only counts when it was found somewhere: in its own picture or in any scene. Otherwise there is None in its place."""
    def through(clip):
        says = [own[name]["says"] if name in own else [name] for name in clip["things"]]
        found = [[] for _ in says]
        for share in [None] if clip.get("still") else moments:
            for _, image in pictures(ffmpeg, clip["file"], at=None if share is None else clip["seconds"] * share):
                fits = iter([much for much, _ in finder.find(image, [w for words in says for w in words])])
                for i, words in enumerate(says):
                    found[i].append(round(max(next(fits) for _ in words), 3))
        return found

    waiting, known = [], {name: o.get("seen") or 0 for name, o in own.items()}
    for clip in clips:
        try:
            found = through(clip)
        except Exception as err:
            yield clip["id"], {"failed": str(err)[:300]}
            continue
        for name, those in zip(clip["things"], found):
            if name in known:
                known[name] = max([known[name], *those])
        if any(name in own for name in clip["things"]):
            waiting.append((clip, found))
        else:
            yield clip["id"], {"found": found}
    for name in {name for clip, _ in waiting for name in clip["things"] if name in own and known[name] < KNOWS}:
        for _, image in pictures(ffmpeg, own[name]["picture"]):
            known[name] = max([known[name], *(much for much, _ in finder.find(image, own[name]["says"]))])
    for clip, found in waiting:
        yield clip["id"], {"found": [those if known.get(name, 1) >= KNOWS else None for name, those in zip(clip["things"], found)]}
