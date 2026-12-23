"""Draws one caption as a see-through PNG. Reads {text, out, width, height} as JSON on stdin.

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
size = round(width * 0.058)
path = next((p for p in FONTS if os.path.exists(p)), None)
font = ImageFont.truetype(path, size) if path else ImageFont.load_default(size)
image = Image.new("RGBA", (width, height))
draw = ImageDraw.Draw(image)

lines, line = [], ""
for word in job["text"].split():
    longer = f"{line} {word}".strip()
    if line and draw.textlength(longer, font=font) > width * 0.8:
        lines.append(line)
        line = word
    else:
        line = longer
lines.append(line)

step = round(size * 1.28)
# Centred at 70% of the height, above the buttons that TikTok and Reels put on top.
y = round(height * 0.70 - step * len(lines) / 2)
for text in lines:
    draw.text((width / 2, y), text, font=font, fill="white", anchor="ma",
              stroke_width=max(2, size // 12), stroke_fill=(0, 0, 0, 210))
    y += step
image.save(job["out"])
