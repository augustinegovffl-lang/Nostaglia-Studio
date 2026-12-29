"""Reads how a video moves, and nothing else: the way of the camera, the rhythm of steps, how the head turns, when something in the picture
moves by itself, and where a face is. Only numbers leave this file. No picture of the video is handed on.

Reads JSON on stdin:
    file    the video
    ffmpeg  what reads it
    width, height   the size of its picture
    model   the face finder, or null
    most    how many seconds are read at most
and prints JSON:
    fps      24, the pictures a second that everything below counts in
    frames   how many
    cuts     the pictures at which another shot begins
    camera   for every picture [x, y, zoom, roll, sure]: how far everything has moved since the picture before, in widths of the picture, how
             much larger it got (1.01 is one percent), how far it turned in degrees, and how sure that is, 0 to 1
    own      for every picture how much of it moves by itself, apart from the camera, in percent
    where    for every picture the middle of what moves by itself, [x, y] as shares of the picture, or null
    way      where the eyes really were in the longest part without a cut, see follow_camera.py, with "from": its first picture, or null when
             that could not be worked out. Only with "track": true, because it takes up to two minutes
    faces    four times a second {"at": picture, "x", "y", "w", "h"} of the largest face, as shares of the picture
"""
import json
import subprocess
import sys

import cv2
import numpy as np

job = json.load(sys.stdin)
FPS, WIDE = 24, 288
TALL = max(2, round(WIDE * job["height"] / job["width"] / 2) * 2)
FACES = 448
TRACKED = 512  # wide enough for small spots to stay apart


def pictures(FACES=FACES, kind="bgr24"):
    child = subprocess.Popen(
        [job["ffmpeg"], "-v", "error", "-t", str(job.get("most", 20)), "-i", job["file"], "-vf", f"fps={FPS},scale={FACES}:-2:flags=area", "-f", "rawvideo", "-pix_fmt", kind, "-"],
        stdout=subprocess.PIPE,
    )
    # What ffmpeg makes of -2.
    tall = round(FACES * job["height"] / job["width"] / 2) * 2
    deep = 3 if kind == "bgr24" else 1
    size = FACES * tall * deep
    while len(raw := child.stdout.read(size)) == size:
        yield np.frombuffer(raw, np.uint8).reshape((tall, FACES, 3) if deep == 3 else (tall, FACES))
    child.stdout.close()
    if child.wait():
        sys.exit("the video could not be read")


def follow(a, b):
    """The move of the whole picture from a to b, and where b does something else."""
    points = cv2.goodFeaturesToTrack(a, 400, 0.008, 6)
    if points is None or len(points) < 20:
        return None
    there, found, _ = cv2.calcOpticalFlowPyrLK(a, b, points, None, winSize=(19, 19), maxLevel=3)
    back, again, _ = cv2.calcOpticalFlowPyrLK(b, a, there, None, winSize=(19, 19), maxLevel=3)
    good = (found.ravel() == 1) & (again.ravel() == 1) & (np.linalg.norm((back - points).reshape(-1, 2), axis=1) < 0.7)
    if good.sum() < 16:
        return None
    matrix, inside = cv2.estimateAffinePartial2D(points[good], there[good], method=cv2.RANSAC, ransacReprojThreshold=0.9, maxIters=600)
    if matrix is None:
        return None
    # How many of the points that were asked for are explained. A cut explains hardly any.
    return matrix, float(inside.sum()) / len(points)


def by_itself(a, b, matrix):
    moved = cv2.warpAffine(a, matrix, (WIDE, TALL), borderMode=cv2.BORDER_REPLICATE)
    inside = cv2.warpAffine(np.full_like(a, 255), matrix, (WIDE, TALL)) > 250
    off = (cv2.GaussianBlur(cv2.absdiff(moved, b), (7, 7), 0) > 10) & inside
    share = float(off.mean() * 100)
    if share < 0.3:
        return share, None
    y, x = np.nonzero(off)
    return share, [round(float(np.median(x)) / WIDE, 3), round(float(np.median(y)) / TALL, 3)]


finder = None
before = colour = None
camera, own, where, faces, cuts = [], [], [], [], []
for i, image in enumerate(pictures()):
    small = cv2.resize(image, (WIDE, TALL), interpolation=cv2.INTER_AREA)
    grey = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    now = cv2.normalize(cv2.calcHist([cv2.cvtColor(small, cv2.COLOR_BGR2HSV)], [0, 1, 2], None, [12, 6, 6], [0, 180, 0, 256, 0, 256]), None, 1, 0, cv2.NORM_L1)
    step = [0, 0, 1, 0, 1]
    share, middle = 0.0, None
    if before is not None:
        how = follow(before, grey)
        other = cv2.compareHist(colour, now, cv2.HISTCMP_BHATTACHARYYA)
        if (how is None or how[1] < 0.12) and other > 0.3:
            cuts.append(i)
        elif how is not None and how[1] >= 0.12:
            matrix, sure = how
            zoom = float(np.hypot(matrix[0, 0], matrix[1, 0]))
            centre = matrix @ np.array([WIDE / 2, TALL / 2, 1.0])
            if 0.8 < zoom < 1.25:
                step = [round(float(centre[0] - WIDE / 2) / WIDE, 5), round(float(centre[1] - TALL / 2) / WIDE, 5), round(zoom, 5), round(float(np.degrees(np.arctan2(matrix[1, 0], matrix[0, 0]))), 3), round(min(1.0, sure * 1.6), 2)]
                share, middle = by_itself(before, grey, matrix)
            else:
                step = [0, 0, 1, 0, 0]
        else:
            step = [0, 0, 1, 0, 0]
    camera.append(step)
    own.append(round(share, 2))
    where.append(middle)
    if job.get("model") and i % 6 == 0:
        if finder is None:
            finder = cv2.FaceDetectorYN.create(job["model"], "", (image.shape[1], image.shape[0]), 0.7)
        found = finder.detect(image)[1]
        if found is not None:
            x, y, w, h = max(found, key=lambda f: f[2] * f[3])[:4]
            faces.append({"at": i, "x": round(float(x) / image.shape[1], 3), "y": round(float(y) / image.shape[0], 3), "w": round(float(w) / image.shape[1], 3), "h": round(float(h) / image.shape[0], 3)})
    before, colour = grey, now
way = None
if job.get("track"):
    greys = list(pictures(TRACKED, "gray"))
    import follow_camera

    edges = [0, *cuts, len(greys)]
    first, last = max(zip(edges, edges[1:]), key=lambda e: e[1] - e[0])
    if last - first >= FPS:
        try:
            way = follow_camera.way(greys[first:last])
        except (cv2.error, np.linalg.LinAlgError, ValueError, IndexError):
            way = None  # what was read above is still there
        if way:
            way["from"] = first
print(json.dumps({"fps": FPS, "frames": len(camera), "cuts": cuts, "camera": camera, "own": own, "where": where, "faces": faces, "way": way}))
