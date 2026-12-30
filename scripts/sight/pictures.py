"""The pictures of a clip, one after the other, read with FFmpeg, and the parts that are cut out of them."""
import subprocess

import cv2
import numpy as np

LARGE = 1280  # larger ones are made this long first, which changes nothing that is looked for here


def pictures(ffmpeg, file, rate=None, at=None, exact=False):
    """Gives (second, picture) for a clip or a single picture. rate: so many a second. at: only the one at this second. exact: the very picture that is
    shown at that second. Otherwise FFmpeg takes one that comes up to half a step later."""
    fit = f"scale='if(gt(iw,ih),min({LARGE},iw),-2)':'if(gt(iw,ih),-2,min({LARGE},ih))':flags=area"
    every = [] if rate is None else [f"fps={rate}{':round=up' if exact else ''}"]
    start = [] if at is None else ["-ss", f"{at:.2f}"]
    one = ["-frames:v", "1"] if rate is None else []
    reader = subprocess.Popen([ffmpeg, "-v", "error", "-nostdin", *start, "-i", file, "-an", "-vf", ",".join([*every, fit]), *one, "-c:v", "bmp", "-f", "image2pipe", "-"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    n = 0
    try:
        while True:
            head = reader.stdout.read(6)
            if len(head) < 6:
                break
            whole = head + reader.stdout.read(int.from_bytes(head[2:6], "little") - 6)
            image = cv2.imdecode(np.frombuffer(whole, np.uint8), cv2.IMREAD_COLOR)
            if image is None:
                break
            yield (n / rate if rate else (at or 0.0)), image
            n += 1
    finally:
        reader.stdout.close()
        reader.kill()
        reader.wait()


def square(image, x, y, w, h, size=224, more=1.0):
    """The square around a part of the picture. Beyond the edge of the picture its last colours go on."""
    side = max(w, h) * more
    middle = (x + w / 2, y + h / 2)
    scale = size / side
    move = np.float32([[scale, 0, size / 2 - middle[0] * scale], [0, scale, size / 2 - middle[1] * scale]])
    return cv2.warpAffine(image, move, (size, size), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)


def network(file):
    return cv2.dnn.readNetFromONNX(file)
