"""Draws all captions of a video at once, each as a see-through PNG that is only as large as its words.

Reads {"width", "height", "captions": [{"text", "out", "how", "y"}]} as JSON on stdin. how: "beat", one or two large words, or "line", a few
smaller ones that take a second line when they are too long. y: where their middle is, from 0 at the top to 1 at the bottom. Prints for
each of them {"x", "y", "width", "height"} in pixels of the video.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONTS = {
    "beat": ["/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"],
    "line": ["/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/Library/Fonts/Arial Bold.ttf"],
}
OTHERS = ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]
WIDEST = 0.76  # the buttons of TikTok and Reels lie over the rest
SIZE = {"beat": 0.115, "line": 0.054}

job = json.load(sys.stdin)
width, height = job["width"], job["height"]
fonts = {}


def font(how, size):
    if (how, size) not in fonts:
        path = next((p for p in FONTS[how] + OTHERS if os.path.exists(p)), None)
        fonts[how, size] = ImageFont.truetype(path, size) if path else ImageFont.load_default(size)
    return fonts[how, size]


ruler = ImageDraw.Draw(Image.new("L", (8, 8)))


def long(text, how, size):
    return ruler.textlength(text, font=font(how, size))


# As few lines as possible, all about as long as each other.
def lines_of(text, how, size):
    words = text.split()
    count = 1 if how == "beat" else max(1, -(-int(long(text, how, size)) // int(width * WIDEST)))
    while True:
        best = None

        def fill(at, left, done):
            nonlocal best
            if left == 1:
                all_lines = done + [" ".join(words[at:])]
                widest = max(long(line, how, size) for line in all_lines)
                if best is None or widest < best[0]:
                    best = (widest, all_lines)
                return
            for to in range(at + 1, len(words) - left + 2):
                fill(to, left - 1, done + [" ".join(words[at:to])])

        fill(0, min(count, len(words)), [])
        if best[0] <= width * WIDEST or count >= min(4, len(words)):
            return best
        count += 1


def draw(caption):
    how = caption["how"]
    size = round(width * SIZE[how])
    widest, lines = lines_of(caption["text"], how, size)
    while widest > width * WIDEST and size > 30:
        size -= 4
        widest, lines = lines_of(caption["text"], how, size)
    # Large words get an edge like a sticker. Small ones get a thin one and a soft shadow, so that they can be read on snow too.
    edge = max(2, size // 8) if how == "beat" else max(2, size // 22)
    blur = 0 if how == "beat" else size // 5
    room = edge + blur * 3
    step = round(size * 1.2)
    w, h = round(widest) + room * 2, step * len(lines) + room * 2
    layer = Image.new("RGBA", (w, h))
    if blur:
        shade = Image.new("L", (w, h))
        pen = ImageDraw.Draw(shade)
        for i, line in enumerate(lines):
            pen.text((w / 2, room + step * i), line, font=font(how, size), fill=235, anchor="ma", stroke_width=edge * 2, stroke_fill=235)
        layer.putalpha(shade.filter(ImageFilter.GaussianBlur(blur)))
    text = Image.new("RGBA", (w, h))
    pen = ImageDraw.Draw(text)
    for i, line in enumerate(lines):
        pen.text((w / 2, room + step * i), line, font=font(how, size), fill="white", anchor="ma", stroke_width=edge, stroke_fill=(0, 0, 0, 235 if how == "beat" else 150))
    Image.alpha_composite(layer, text).save(caption["out"])
    return {"x": round((width - w) / 2), "y": round(height * caption["y"] - h / 2), "width": w, "height": h}


print(json.dumps([draw(c) for c in job["captions"]]))
