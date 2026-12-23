"""Speaks lines with the free Kokoro voice "Adam". Reads JSON on stdin:
{"model": folder, "speaker": 11, "lines": [{"text", "out", "speed"}]}. Writes one WAV per line.

The model file is large, so all the lines of a video are spoken in one go.
"""
import array
import json
import re
import sys
import wave

ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "- - twenty thirty forty fifty sixty seventy eighty ninety".split()
ORDINALS = {"one": "first", "two": "second", "three": "third", "five": "fifth", "eight": "eighth", "nine": "ninth", "twelve": "twelfth"}


def number(n):
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + ("-" + ONES[n % 10] if n % 10 else "")
    for size, name in ((10**9, "billion"), (10**6, "million"), (1000, "thousand"), (100, "hundred")):
        if n >= size:
            rest = n % size
            return f"{number(n // size)} {name}" + (f" {'and ' if rest < 100 else ''}{number(rest)}" if rest else "")


def year(n):
    if n % 100 == 0:
        return f"{number(n // 100)} hundred"
    return f"{number(n // 100)} {'oh ' if n % 100 < 10 else ''}{number(n % 100)}"


def ordinal(n):
    head, dash, last = re.match(r"(.*?)([ -]?)([a-z]+)$", number(n)).groups()
    last = ORDINALS.get(last) or (last[:-1] + "ieth" if last.endswith("y") else last + "th")
    return head + dash + last


def whole(match):
    text = match[0].replace(",", "")
    if len(text) > 12:
        return " ".join(ONES[int(d)] for d in text)
    n = int(text)
    years = len(match[0]) == 4 and (1100 <= n < 2000 or 2010 <= n < 2100)
    return year(n) if years else number(n)


# The voice skips digits, so they are written out as words.
def spell(text):
    text = re.sub(r"[\"“”*_]", "", text).replace("…", "...").replace("’", "'").replace("&", " and ")
    text = re.sub(r"\$(\d[\d,]*)", lambda m: f"{m[1]} dollar{'' if m[1] == '1' else 's'}", text)
    text = re.sub(r"(\d)\s*%", r"\1 percent", text)
    text = re.sub(r"\b(\d{1,2}):(\d\d)\b", lambda m: number(int(m[1])) + ("" if m[2] == "00" else (" oh " if m[2] < "10" else " ") + number(int(m[2]))), text)
    text = re.sub(r"\b(\d{1,9})(st|nd|rd|th)\b", lambda m: ordinal(int(m[1])), text)
    text = re.sub(r"(\d)\.(\d+)", lambda m: f"{m[1]} point {' '.join(ONES[int(d)] for d in m[2])}", text)
    text = re.sub(r"\d{1,3}(?:,\d{3})+|\d+", whole, text)
    return re.sub(r"\s+", " ", text).strip()


def main():
    job = json.load(sys.stdin)
    import sherpa_onnx as so

    at = lambda name: f"{job['model']}/{name}"
    kokoro = so.OfflineTtsKokoroModelConfig(
        model=at("model.onnx"), voices=at("voices.bin"), tokens=at("tokens.txt"),
        data_dir=at("espeak-ng-data"), lexicon=at("lexicon-us-en.txt"))
    voice = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=kokoro, num_threads=4)))
    for line in job["lines"]:
        audio = voice.generate(spell(line["text"]), sid=job["speaker"], speed=line["speed"])
        samples = audio.samples
        loud = [i for i, s in enumerate(samples) if abs(s) > 0.012]
        if not loud:
            sys.exit("the voice was silent")
        samples = samples[max(0, loud[0] - 200):loud[-1] + 900]
        pcm = array.array("h", (int(max(-1.0, min(1.0, s)) * 32767) for s in samples))
        with wave.open(line["out"], "wb") as f:
            f.setnchannels(1)
            f.setsampwidth(2)
            f.setframerate(audio.sample_rate)
            f.writeframes(pcm.tobytes())


if __name__ == "__main__":
    main()
