"""Finds faces in many pictures at once. Reads {"model", "pictures"} as JSON on stdin, with the paths of the pictures, and prints for every
picture a list of {"x", "y", "w", "h", "sure"}, as shares of the picture."""
import json
import sys

import cv2

job = json.load(sys.stdin)
found = []
for path in job["pictures"]:
    image = cv2.imread(path)
    faces = None
    if image is not None:
        height, width = image.shape[:2]
        faces = cv2.FaceDetectorYN.create(job["model"], "", (width, height), 0.7).detect(image)[1]
    found.append([] if faces is None else [
        {"x": round(float(f[0]) / width, 4), "y": round(float(f[1]) / height, 4), "w": round(float(f[2]) / width, 4), "h": round(float(f[3]) / height, 4), "sure": round(float(f[14]), 2)}
        for f in faces])
print(json.dumps(found))
