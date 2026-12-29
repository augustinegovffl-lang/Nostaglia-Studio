"""Speaks lines with one of the free Kokoro voices. Reads JSON on stdin:
{"model": folder, "speaker": 11, "bright": true, "range": [65, 280], "lines": [{"text", "out", "speed", "pitch", "swing", "lift"}]}.
speaker: its number in the model. bright: close and clear, like the narrators of town shorts. range: its lowest and highest note, in Hz.
Writes one WAV per line.

The model file is large, so all the lines of a video are spoken in one go.
"""
import json
import re
import sys
import tempfile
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
    text = re.sub(r"([a-z])\1{2,}", r"\1", text)  # "Patriiick" is said slowly, not spelled out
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
FASTEST = 6.2  # syllables in a second
FASTEST_SHORT = 5.2  # two or three words need more time to be understood


def syllables(text):
    words = re.findall(r"[a-z']+", text.lower())
    return sum(max(1, len(re.findall(r"[aeiouy]+", re.sub(r"e$", "", w)))) for w in words)


def trim(samples):
    loud = np.flatnonzero(np.abs(samples) > QUIET)
    return samples[max(0, loud[0] - 700):loud[-1] + 900] if len(loud) else samples[:0]


# How high the voice is every 10 ms, in semitones above or below its own middle.
def melody(samples, rate, lowest, highest):
    step, size = rate // 100, rate // 25
    low, high = rate // highest, rate // lowest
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
def perform(samples, rate, pitch, swing, lift, notes=(65, 280)):
    curve = melody(samples, rate, *notes) * swing
    curve = curve + lift * np.clip(np.linspace(-1.8, 1, len(curve)), 0, 1)
    finer = 4
    spectrum = np.fft.rfft(samples)
    fine = np.fft.irfft(np.pad(spectrum, (0, len(samples) * finer // 2 + 1 - len(spectrum))), len(samples) * finer) * finer
    speed = pitch * 2 ** (np.interp(np.arange(len(samples)), np.arange(len(curve)) * (rate // 100) + rate // 50, curve) / 12)
    heard = np.concatenate([[0], np.cumsum(1 / speed)]) / rate
    times = np.arange(int(heard[-1] * OUT_RATE)) / OUT_RATE
    places = np.interp(times, heard, np.arange(len(heard)))
    return np.interp(places * finer, np.arange(len(fine)), fine)


# Say the same thing slower without making it lower, by repeating short overlapping pieces where they match best.
def longer(samples, rate, times):
    size, search = rate // 33, rate // 90
    if times <= 1.02 or len(samples) < size + 2 * search:
        return samples
    hop = size // 2
    fade = np.hanning(size) + 1e-3
    out = np.zeros(int(len(samples) * times) + size)
    weight = np.zeros(len(out))
    expected = None
    for at in range(0, len(out) - size, hop):
        want = min(int(at / times), len(samples) - size)
        best = want
        if expected is not None:
            spots = range(max(0, want - search), min(len(samples) - size, want + search) + 1)
            best = max(spots, key=lambda i: float(np.dot(samples[i:i + size], expected)))
        out[at:at + size] += samples[best:best + size] * fade
        weight[at:at + size] += fade
        follow = samples[best + hop:best + hop + size]
        expected = np.pad(follow, (0, size - len(follow)))
    return (out / np.maximum(weight, 0.05))[:int(len(samples) * times)]


# "Patriiick": hold the last vowel.
def hold_vowel(samples, rate):
    step = rate // 100
    level = np.array([np.sqrt((samples[i:i + step] ** 2).mean()) for i in range(0, len(samples) - step, step)])
    voiced = level > 0.3 * level.max() if len(level) else level
    runs = [run for run in np.split(np.arange(len(voiced)), np.flatnonzero(np.diff(voiced.astype(int))) + 1) if len(run) > 4 and voiced[run[0]]]
    if not runs:
        return samples
    start, end = (runs[-1][0] + len(runs[-1]) // 3) * step, runs[-1][-1] * step  # the r before it stays as it is
    return np.concatenate([samples[:start], longer(samples[start:end], rate, 5), samples[end:]])


# The voice mumbles a word or two on their own. In a sentence they come out clearly,
# so say one, and keep only what follows its pause.
def after_pause(samples, rate):
    loud = np.flatnonzero(np.abs(samples) >= QUIET)
    loud = loud[loud > rate * 0.4]
    if len(loud) < 2:
        return None
    pauses = np.diff(loud)
    longest = int(np.argmax(pauses))
    if pauses[longest] < rate * 0.1:
        return None
    return samples[loud[longest + 1] - 1200:]  # keep the soft start of an "h"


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


# The narrators of these shorts sound close and bright, so soften the low sounds and bring out the clear ones.
def brighten(samples):
    spectrum = np.fft.rfft(samples)
    pitches = np.fft.rfftfreq(len(samples), 1 / OUT_RATE)
    boost = np.interp(pitches, [0, 300, 700, 1000, 2700, 4500, 7000], [-4, -3, 0, 5, 9, 5, 1])
    return np.fft.irfft(spectrum * 10 ** (boost / 20), len(samples))


# How single letters and common pairs sound, for the bits of a word that no known word covers.
LETTERS = dict(zip("abcdefghijklmnopqrstuvwxyz", "æ b k d ɛ f ɡ h ɪ ʤ k l m n ɑ p k ɹ s t ʌ v w ks i z".split()))
LETTERS.update({"sh": "ʃ", "ch": "ʧ", "th": "θ", "ph": "f", "ck": "k", "oo": "u", "ee": "i", "ea": "i", "ai": "A", "ay": "A", "oa": "O", "ow": "O", "ou": "W", "er": "ɚ", "ng": "ŋ", "qu": "k w", "ie": "i"})
DOUBLES = re.compile(r"([bcdfgklmnprstvz])\1")


# The voice silently skips words that are not in its dictionary, such as "Patrick" or made-up names.
# So build those from words that are: pat + rick, bumble + berry.
def sound_out(word, known):
    best = {0: (0, [])}
    for end in range(1, len(word) + 1):
        ways = []
        for start in range(end):
            piece = word[start:end]
            cost, sounds = best[start]
            if len(piece) > 2 and piece in known:
                ways.append((cost + 2.2, sounds + known[piece]))
            elif piece in LETTERS:
                ways.append((cost + (1.6 if len(piece) > 1 else 1.3), sounds + LETTERS[piece].split()))
        best[end] = min(ways, key=lambda way: way[0]) if ways else (best[end - 1][0] + 9, best[end - 1][1])
    # A made-up word is said with the weight on its first part, like most English names.
    sounds = [sound for sound in best[len(word)][1] if sound not in "ˈˌ"]
    at = next((i for i, x in enumerate(sounds) if x in "æɛɪɑɔʌuiAOWIɜɚʊ"), 0)
    sounds.insert(at, "ˈ")
    return sounds


NAMES = """alexander æ l ɪ ɡ z ˈ æ n d ɚ|amelia ə m ˈ i l i ə|barbara b ˈ ɑ ɹ b ɹ ə|brenda b ɹ ˈ ɛ n d ə|cecilia s ɪ s ˈ i l i ə|chloe k l ˈ O i|derek d ˈ ɛ ɹ ɪ k
emma ˈ ɛ m ə|ethan ˈ i θ ə n|gerald ʤ ˈ ɛ ɹ ə l d|jeremy ʤ ˈ ɛ ɹ ə m i|kyle k ˈ I ə l|fiona f i ˈ O n ə|gary ɡ ˈ ɛ ɹ i|jessica ʤ ˈ ɛ s ɪ k ə|julia ʤ ˈ u l i ə|kevin k ˈ ɛ v ɪ n|leo l ˈ i O|linda l ˈ ɪ n d ə|lisa l ˈ i s ə|lucas l ˈ u k ə s
maria m ə ɹ ˈ i ə|martha m ˈ ɑ ɹ θ ə|melissa m ə l ˈ ɪ s ə|mia m ˈ i ə|michael m ˈ I k ə l|monica m ˈ ɑ n ɪ k ə|nathan n ˈ A θ ə n|noah n ˈ O ə|oliver ˈ ɑ l ɪ v ɚ|olivia ə l ˈ ɪ v i ə
pamela p ˈ æ m ə l ə|patricia p ə t ɹ ˈ ɪ ʃ ə|rebecca ɹ ə b ˈ ɛ k ə|sandra s ˈ æ n d ɹ ə|sophia s O f ˈ i ə|stephen s t ˈ i v ə n|theo θ ˈ i O|tina t ˈ i n ə|yolanda j O l ˈ ɑ n d ə"""


def new_words(texts, lexicon):
    known = {name.split()[0]: name.split()[1:] for name in re.split(r"[|\n]", NAMES)}
    listed = set()
    with open(lexicon, encoding="utf-8") as f:
        for line in f:
            word, *sounds = line.split()
            known.setdefault(word, sounds)
            listed.add(word)
    found = {}
    for word in set(re.findall(r"[a-z]+(?:'[a-z]+)?", " ".join(texts).lower().replace("’", "'"))):
        if word in listed:
            continue
        stem, _, end = word.partition("'")
        sounds = known.get(stem) or sound_out(re.sub(r"(?<=[aiou][bcdfgklmnprstvz])e$", "", DOUBLES.sub(r"\1", stem)), known)
        found[word] = sounds + (["z"] if end == "s" else [])
        found.setdefault(stem, sounds)
    return {word: sounds for word, sounds in found.items() if word not in listed}


def main():
    job = json.load(sys.stdin)
    import sherpa_onnx as so

    at = lambda name: f"{job['model']}/{name}"
    lexicon = at("lexicon-us-en.txt")
    extra = new_words([spell(line["text"]) for line in job["lines"]], lexicon)
    folder = tempfile.TemporaryDirectory()
    if extra:
        with open(f"{folder.name}/words.txt", "w", encoding="utf-8") as f:
            f.writelines(f"{word} {' '.join(sounds)}\n" for word, sounds in extra.items())
        lexicon += f",{folder.name}/words.txt"
    kokoro = so.OfflineTtsKokoroModelConfig(
        model=at("model.onnx"), voices=at("voices.bin"), tokens=at("tokens.txt"),
        data_dir=at("espeak-ng-data"), lexicon=lexicon)
    voice = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=kokoro, num_threads=4)))
    for line in job["lines"]:
        text = spell(line["text"])
        say = lambda words: voice.generate(words, sid=job["speaker"], speed=line["speed"])
        stretched = re.search(r"([A-Za-z])\1{2,}", line["text"])
        # Said slowly, a line of a few words gets a mumble in front. So it is said at a normal pace, and made longer afterwards.
        slower = 1
        if len(text.split()) < 4:
            slower = max(1, 0.85 / line["speed"])
            line["speed"] = max(line["speed"], 0.85)
        for _ in range(3):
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
            if stretched:
                samples = hold_vowel(samples, audio.sample_rate)
            samples = longer(samples, audio.sample_rate, slower)
            samples = perform(samples, audio.sample_rate, line["pitch"], line["swing"], line["lift"], job.get("range", (65, 280)))
            # Now and then the voice rushes a line so much that nobody can follow it. Then say it again, slower.
            rush = syllables(text) / (len(samples) / OUT_RATE) / (FASTEST if len(text.split()) > 3 else FASTEST_SHORT)
            if rush <= 1.03:
                break
            if len(text.split()) < 4:
                slower *= rush
            else:
                line["speed"] /= min(rush, 1.6)
        save(line["out"], brighten(samples) if job.get("bright", True) else samples)


if __name__ == "__main__":
    main()
