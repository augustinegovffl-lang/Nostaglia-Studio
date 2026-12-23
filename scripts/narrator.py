"""Speaks lines with the free Kokoro voice "Adam". Reads JSON on stdin:
{"model": folder, "speaker": 11, "lines": [{"text", "out", "speed", "pitch", "swing", "lift"}]}.
Writes one WAV per line.

The model file is large, so all the lines of a video are spoken in one go.
"""
import json
import re
import sys
import wave

import numpy as np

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


QUIET = 0.012
OUT_RATE = 48000
LOUDNESS = 0.08  # the same for every piece, so that only the delivery makes some louder
LEAD = "And he goes... "


def trim(samples):
    loud = np.flatnonzero(np.abs(samples) > QUIET)
    return samples[max(0, loud[0] - 700):loud[-1] + 900] if len(loud) else samples[:0]


# How high the voice is every 10 ms, in semitones above or below its own middle.
def melody(samples, rate):
    step, size = rate // 100, rate // 25
    low, high = rate // 280, rate // 65
    heights = []
    for start in range(0, max(1, len(samples) - size), step):
        frame = samples[start:start + size]
        frame = frame - frame.mean()
        if len(frame) < size or np.sqrt((frame ** 2).mean()) < 0.02:
            heights.append(np.nan)
            continue
        match = np.fft.irfft(np.abs(np.fft.rfft(frame, size * 2)) ** 2)[:size]
        best = low + int(np.argmax(match[low:high]))
        heights.append(rate / best if match[best] > 0.45 * match[0] else np.nan)
    heights = np.array(heights)
    known = np.flatnonzero(~np.isnan(heights))
    if len(known) < 5:
        return np.zeros(len(heights))
    notes = 12 * np.log2(heights[known] / np.median(heights[known]))
    notes = np.clip(notes, -4, 4)
    notes = np.array([np.median(notes[max(0, i - 2):i + 3]) for i in range(len(notes))])
    curve = np.interp(np.arange(len(heights)), known, notes)
    soft = np.hanning(9)
    return np.convolve(np.pad(curve, 4, mode="edge"), soft / soft.sum(), mode="valid")


# Play the voice like a tape: faster is higher. Going faster where the voice already goes up,
# and slower where it goes down, makes a flat voice lively.
def perform(samples, rate, pitch, swing, lift):
    curve = melody(samples, rate) * swing
    curve = curve + lift * np.clip(np.linspace(-1.8, 1, len(curve)), 0, 1)
    finer = 4
    spectrum = np.fft.rfft(samples)
    fine = np.fft.irfft(np.pad(spectrum, (0, len(samples) * finer // 2 + 1 - len(spectrum))), len(samples) * finer) * finer
    speed = pitch * 2 ** (np.interp(np.arange(len(samples)), np.arange(len(curve)) * (rate // 100) + rate // 50, curve) / 12)
    heard = np.concatenate([[0], np.cumsum(1 / speed)]) / rate
    times = np.arange(int(heard[-1] * OUT_RATE)) / OUT_RATE
    places = np.interp(times, heard, np.arange(len(heard)))
    return np.interp(places * finer, np.arange(len(fine)), fine)


# The voice mumbles a word or two on their own. In a sentence they come out clearly,
# so say one, and keep only what follows its pause.
def after_pause(samples, rate):
    since = None
    for i in range(int(rate * 0.4), len(samples)):
        if abs(samples[i]) < QUIET:
            since = i if since is None else since
        else:
            if since is not None and i - since > rate * 0.1:
                return samples[i - 1200:]  # keep the soft start of an "h"
            since = None
    return None


def save(name, samples):
    samples = trim(samples / np.abs(samples).max())
    samples = samples / np.abs(samples).max()
    strong = np.abs(samples) > QUIET
    samples = np.clip(samples * LOUDNESS / np.sqrt((samples[strong] ** 2).mean()), -1, 1)
    with wave.open(name, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(OUT_RATE)
        f.writeframes((samples * 32767).astype("<i2").tobytes())


# Play at a changing speed: rate_at gets the place in the sound, from 0 to 1.
def tape(samples, rate, speed_at):
    curve = speed_at(np.linspace(0, 1, len(samples)))
    heard = np.concatenate([[0], np.cumsum(1 / curve)]) / rate
    times = np.arange(int(heard[-1] * OUT_RATE)) / OUT_RATE
    finer = 4
    spectrum = np.fft.rfft(samples)
    fine = np.fft.irfft(np.pad(spectrum, (0, len(samples) * finer // 2 + 1 - len(spectrum))), len(samples) * finer) * finer
    return np.interp(np.interp(times, heard, np.arange(len(heard))) * finer, np.arange(len(fine)), fine)


# Longer or shorter without changing how high it is: overlapping pieces, each placed where it fits best.
def stretch(samples, rate, times):
    size, hop, seek = rate // 25, rate // 50, rate // 90
    window = np.hanning(size)
    padded = np.concatenate([samples, np.zeros(size + seek * 2)])
    out = np.zeros(int(len(samples) * times) + size * 2)
    weight = np.full(len(out), 1e-6)
    last = 0
    for n in range(int(len(samples) * times) // hop):
        at = int(n * hop / times)
        if n:
            wanted = padded[last + hop:last + hop + size]
            tries = range(max(0, at - seek), at + seek, 4)
            at = max(tries, key=lambda t: float(np.dot(padded[t:t + size][:len(wanted)], wanted)))
        piece = padded[at:at + size]
        out[n * hop:n * hop + size] += piece * window
        weight[n * hop:n * hop + size] += window
        last = at
    return (out / weight)[:int(len(samples) * times)]


# The loudest stretch of the word, which is its vowel, as (start, end).
def vowel(samples, rate):
    step = rate // 100
    heights = melody(samples, rate)
    power = np.array([np.sqrt((samples[i * step:(i + 2) * step] ** 2).mean()) for i in range(len(heights))])
    strong = np.flatnonzero(power > power.max() * 0.45)
    return strong[0] * step, min(len(samples), (strong[-1] + 1) * step)


def up(semitones):
    return 2 ** (np.asarray(semitones) / 12)


# The magic word of a story bursts out in one of these ways. say(speaker, speed) speaks the word.
def burst(kind, say, speaker, rate, pitch):
    word = say(speaker, 0.85)
    start, end = vowel(word, rate)
    # The hiss at the end is not raised as much, or nobody could hear it.
    hiss = tape(word[end:], rate, lambda t: np.full(len(t), pitch * 0.8)) * 2
    if kind == "crack":  # a scream that breaks
        long = np.concatenate([word[:start], stretch(word[start:end], rate, 4)])
        sound = tape(long, rate, lambda t: pitch * up(np.where(t < 0.3, t * 14, np.where(t < 0.42, -5, 9 + 2 * np.sin(t * 95)))))
        return np.concatenate([np.tanh(sound / np.abs(sound).max() * 5) * np.abs(sound).max(), hiss])
    if kind == "long":  # HUUUUUSSS, higher and higher
        long = np.concatenate([word[:start], stretch(word[start:end], rate, 7)])
        sound = tape(long, rate, lambda t: pitch * up(-4 + 13 * t ** 1.4 + np.sin(t * 70) * 0.7))
        return np.concatenate([sound, tape(stretch(word[end:], rate, 2), rate, lambda t: np.full(len(t), pitch * 0.8)) * 2])
    if kind == "stutter":  # hu-hu-hu-hu-HUSS
        cut = word[:start + int((end - start) * 0.45)]
        fade = np.minimum(1, np.arange(len(cut), 0, -1) / (rate * 0.012))
        parts = []
        for n in range(6):
            parts += [tape(cut * fade, rate, lambda t, n=n: np.full(len(t), pitch * up(n * 1.6 - 3))), np.zeros(int(OUT_RATE * 0.02))]
        return np.concatenate(parts + [tape(word[:end], rate, lambda t: pitch * up(8 + 4 * t)) * 1.5, hiss])
    if kind == "crowd":  # a whole town of kids, with an echo
        chance = np.random.default_rng(5)
        voices = [say(s, 0.85) for s in (speaker, 2, 3, 14, 18)]
        out = np.zeros(int(OUT_RATE * 2.2))
        for n in range(16):
            one = tape(voices[n % len(voices)], rate, lambda t, h=chance.uniform(-1, 9): pitch * up(h - 2 * t))
            one /= np.abs(one).max()
            at = int(OUT_RATE * chance.uniform(0, 0.16))
            out[at:at + len(one)] += one[:len(out) - at]
        dry = out.copy()
        for n, delay in enumerate((0.24, 0.48, 0.72, 0.96)):
            shift = int(OUT_RATE * delay)
            out[shift:] += dry[:-shift] * 0.5 ** (n + 1)
        return np.tanh(out / np.abs(out).max() * 2.5)
    # a wobbly cartoon yelp
    long = np.concatenate([word[:start], stretch(word[start:end], rate, 5)])
    sound = tape(long, rate, lambda t: pitch * up(3 + 5 * np.sin(np.pi * t) + 6 * np.sin(2 * np.pi * (3 + 3 * t) * t * 1.4)))
    return np.concatenate([sound, hiss])


def main():
    job = json.load(sys.stdin)
    import sherpa_onnx as so

    at = lambda name: f"{job['model']}/{name}"
    kokoro = so.OfflineTtsKokoroModelConfig(
        model=at("model.onnx"), voices=at("voices.bin"), tokens=at("tokens.txt"),
        data_dir=at("espeak-ng-data"), lexicon=at("lexicon-us-en.txt"))
    voice = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=kokoro, num_threads=4)))
    for line in job["lines"]:
        text = spell(line["text"])
        say = lambda words: voice.generate(words, sid=job["speaker"], speed=line["speed"])
        if line.get("burst"):
            def word(speaker, speed):
                audio = voice.generate(LEAD + text.rstrip(".,!?"), sid=speaker, speed=speed)
                sound = np.array(audio.samples)
                cut = after_pause(sound, audio.sample_rate)
                return trim(sound if cut is None else cut)
            samples = burst(line["burst"], word, job["speaker"], voice.sample_rate, line["pitch"])
            save(line["out"], samples)
            continue
        samples = None
        if len(text.split()) < 4:
            audio = say(LEAD + text.rstrip(".,!?"))  # a mark at the end adds a mumble
            samples = after_pause(np.array(audio.samples), audio.sample_rate)
        if samples is None:
            audio = say(text)
            samples = np.array(audio.samples)
        samples = trim(samples)
        if not len(samples):
            sys.exit("the voice was silent")
        samples = perform(samples, audio.sample_rate, line["pitch"], line["swing"], line["lift"])
        save(line["out"], samples)


if __name__ == "__main__":
    main()
