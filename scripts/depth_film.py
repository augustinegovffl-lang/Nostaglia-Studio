# How far away everything is in a scene on flat ground, as a film: near is light and far is dark. The ground is worked out from where the eyes are,
# and whoever stands on it is as far away as the place they stand on. Only used for scenes that the app has put together itself, see src/roadside.js.
#
# Reads one JSON object from the standard input:
#   width, height, fps, ffmpeg, target
#   view      horizon (0 at the top, 1 at the bottom), eye (m), fov (degrees from top to bottom)
#   eyes      for each picture [x, y, z, yaw, pitch, roll], compared with the view, z forward
#   things    [{ mask, away }]: a film that is white where it is, and how far away it is in each picture
import json
import subprocess
import sys

import cv2
import numpy as np

job = json.load(sys.stdin)
W, H, view = job["width"], job["height"], job["view"]
FAR, NEAR = 80.0, 0.85
focal = 0.5 / np.tan(np.radians(view["fov"]) / 2)
x, y = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H)
rays = np.stack([(x - 0.5) * (W / H) / focal, (view["horizon"] - y) / focal, -np.ones_like(x)], -1)
masks = [cv2.VideoCapture(thing["mask"]) for thing in job["things"]]
film = subprocess.Popen(
    [job["ffmpeg"], "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{W}x{H}", "-r", str(job["fps"]), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-crf", "12", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_range", "tv", "-movflags", "+faststart", job["target"]],
    stdin=subprocess.PIPE,
)
for n, (_, up, _, yaw, pitch, roll) in enumerate(job["eyes"]):
    a, b, c = np.radians([-yaw, pitch, -roll])
    # The height of every ray in the world: first the tilted head, then the nod. Turning to the side doesn't change it.
    high = (rays[..., 0] * np.sin(c) + rays[..., 1] * np.cos(c)) * np.cos(b) - rays[..., 2] * np.sin(b)
    with np.errstate(divide="ignore"):
        away = np.where(high < -1e-4, (view["eye"] + up) / np.maximum(-high, 1e-4), np.inf)
    away[(away > FAR) & np.isfinite(away)] = FAR
    for mask, thing in zip(masks, job["things"]):
        there, picture = mask.read()
        if there and thing["away"][n] > 0.1:
            shape = cv2.resize(picture[..., 0], (W, H), interpolation=cv2.INTER_LINEAR) > 127
            away[shape] = np.minimum(away[shape], thing["away"][n])
    film.stdin.write(np.clip(255 * NEAR / np.maximum(away, NEAR), 0, 255).astype(np.uint8).tobytes())
film.stdin.close()
if film.wait():
    sys.exit("the film could not be written")
