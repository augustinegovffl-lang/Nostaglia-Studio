"""The narrator with feeling on this Mac: Maya1 says the words, and SNAC turns what it says into sound.

feeling.py say    reads {"model", "about", "text", "seed", "most", "before": [{"text", "codes"}]} as JSON on stdin and
                  prints {"codes", "whole"}. "before" is what was already said, so a second part keeps the same voice.
feeling.py sound  reads {"decoder", "codes", "out"} and writes a 24 kHz mono WAV.

The two run in different Pythons: the first in the one that also runs the writer, the second in the narrator's own.
"""
import json
import sys
import wave

# Maya1's own marks around the words and the voice
START, WORDS, WORDS_END, ANSWER, VOICE, VOICE_END, ANSWER_END = 128259, 128000, 128009, 128260, 128261, 128258, 128262
SPEAK = 128257
FIRST, LAST = 128266, 156937  # the tokens that are sound, seven for every moment


def say(job):
    import mlx.core as mx
    from mlx_lm import load
    from mlx_lm.generate import generate_step
    from mlx_lm.sample_utils import make_logits_processors, make_sampler

    model, tokenizer = load(job["model"])

    def asked(text):
        words = tokenizer.encode(f'<description="{job["about"]}"> {text}', add_special_tokens=False)
        return [START, WORDS, *words, WORDS_END, ANSWER, VOICE, SPEAK]

    prompt = []
    for part in job["before"]:
        prompt += [*asked(part["text"]), *part["codes"], VOICE_END, ANSWER_END]
    prompt += asked(job["text"])
    mx.random.seed(job["seed"])
    codes, whole = [], False
    steps = generate_step(
        mx.array(prompt), model, max_tokens=job["most"], sampler=make_sampler(temp=0.65, top_p=0.9),
        logits_processors=make_logits_processors(repetition_penalty=1.1, repetition_context_size=64))
    for token, _ in steps:
        token = int(token)
        if token == VOICE_END:
            whole = True
            break
        if FIRST <= token <= LAST:
            codes.append(token)
    # An answer that never ends has lost its way.
    print("<<<ANSWER>>>" + json.dumps({"codes": codes, "whole": whole}))


def sound(job):
    import numpy as np
    import onnxruntime

    codes = np.array(job["codes"][:len(job["codes"]) // 7 * 7], np.int64).reshape(-1, 7)
    codes = (codes - FIRST) % 4096
    layers = [codes[:, [0]], codes[:, [1, 4]], codes[:, [2, 3, 5, 6]]]
    decoder = onnxruntime.InferenceSession(job["decoder"], providers=["CPUExecutionProvider"])
    wave_form = decoder.run(None, {i.name: layer.reshape(1, -1) for i, layer in zip(decoder.get_inputs(), layers)})[0]
    with wave.open(job["out"], "wb") as w:
        w.setparams((1, 2, 24000, 0, "NONE", "NONE"))
        w.writeframes((np.clip(wave_form.reshape(-1), -1, 1) * 32767).astype(np.int16).tobytes())


if __name__ == "__main__":
    {"say": say, "sound": sound}[sys.argv[1]](json.load(sys.stdin))
