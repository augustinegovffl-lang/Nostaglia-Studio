"""Finds faces in many pictures at once. Reads {"model", "pictures", "width", "least"} as JSON on stdin, with the paths of the pictures, and prints
for every picture a list of {"x", "y", "w", "h", "sure"}, as shares of the picture. width: larger pictures are made this small first. In large
ones a wheel or a stone is easily taken for a face. least: how sure it has to be of a face, from 0 to 1."""
import json
import sys

import cv2

job = json.load(sys.stdin)
found = []
for path in job["pictures"]:
    image = cv2.imread(path)
    faces = None
    if image is not None:
        small = job.get("width", 0) / image.shape[1]
        if 0 < small < 1:
            image = cv2.resize(image, None, fx=small, fy=small, interpolation=cv2.INTER_AREA)
        height, width = image.shape[:2]
        faces = cv2.FaceDetectorYN.create(job["model"], "", (width, height), job.get("least", 0.7)).detect(image)[1]
    found.append([] if faces is None else [
        {"x": round(float(f[0]) / width, 4), "y": round(float(f[1]) / height, 4), "w": round(float(f[2]) / width, 4), "h": round(float(f[3]) / height, 4), "sure": round(float(f[14]), 2)}
        for f in faces])
print(json.dumps(found))
