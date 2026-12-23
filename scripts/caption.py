"""Draws one caption as a see-through PNG. Reads {text, out, width, height, big} as JSON on stdin.

FFmpeg from Homebrew often can't draw text, so captions are drawn here instead.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

FONTS = [
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]

job = json.load(sys.stdin)
width, height = job["width"], job["height"]
big = job.get("big")  # one or two large words: True for the middle, "low" to stay off a face
size = round(width * (0.125 if big else 0.058))
path = next((p for p in FONTS if os.path.exists(p)), None)
font = ImageFont.truetype(path, size) if path else ImageFont.load_default(size)
image = Image.new("RGBA", (width, height))
draw = ImageDraw.Draw(image)

while big and draw.textlength(job["text"], font=font) > width * 0.88 and size > 40:
    size -= 6
    font = ImageFont.truetype(path, size) if path else ImageFont.load_default(size)

lines, line = [], ""
for word in ([job["text"]] if big else job["text"].split()):
    longer = f"{line} {word}".strip()
    if line and draw.textlength(longer, font=font) > width * 0.8:
        lines.append(line)
        line = word
    else:
        line = longer
lines.append(line)

step = round(size * 1.28)
# Centred at 70% of the height, above the buttons that TikTok and Reels put on top.
y = round(height * (0.56 if big is True else 0.70) - step * len(lines) / 2)
for text in lines:
    draw.text((width / 2, y), text, font=font, fill="white", anchor="ma",
              stroke_width=max(2, size // (8 if big else 12)), stroke_fill=(0, 0, 0, 210))
    y += step
image.save(job["out"])
