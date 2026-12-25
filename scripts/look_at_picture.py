"""Looks for a person's face in a picture. Reads {"picture", "model"} as JSON on stdin and prints
{"face": bool, "faces": how many} and, for the blocky look, the colours of their skin, hair and top.
"""
import json
import sys

import cv2
import numpy as np

job = json.load(sys.stdin)
image = cv2.imread(job["picture"])
if image is None:
    sys.exit("the picture could not be read")
size = max(image.shape[:2])
if size > 1000:
    image = cv2.resize(image, None, fx=1000 / size, fy=1000 / size, interpolation=cv2.INTER_AREA)
height, width = image.shape[:2]
finder = cv2.FaceDetectorYN.create(job["model"], "", (width, height), 0.6)
_, faces = finder.detect(image)
if faces is None:
    print(json.dumps({"face": False, "faces": 0}))
    sys.exit()


# The most usual colour in a part of the picture, given as shares of the face's own size.
def colour(left, top, right, bottom):
    part = image[max(0, int(y + top * h)):max(0, int(y + bottom * h)), max(0, int(x + left * w)):max(0, int(x + right * w))]
    if part.size < 60:
        return None
    pixels = part.reshape(-1, 3).astype(np.float32)
    _, labels, middles = cv2.kmeans(pixels, min(3, len(pixels)), None, (3, 20, 1.0), 2, cv2.KMEANS_PP_CENTERS)
    blue, green, red = middles[np.bincount(labels.ravel()).argmax()]
    return f"#{int(red):02x}{int(green):02x}{int(blue):02x}"


cv2.setRNGSeed(1)
x, y, w, h = max(faces, key=lambda f: f[2] * f[3])[:4]
found = {"skin": colour(0.25, 0.5, 0.75, 0.7), "hairColour": colour(0.25, -0.2, 0.75, -0.04), "topColour": colour(-0.1, 1.35, 1.1, 1.9)}
print(json.dumps({"face": True, "faces": len(faces), **{k: v for k, v in found.items() if v}}))
