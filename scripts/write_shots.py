"""Runs the local Gemma 3 model. Every line on stdin is one question as JSON, {model, system, user, max_tokens, seed, temp, which}, and every
answer is one line on stdout. The model stays loaded until stdin ends, because loading it takes longer than many of the answers.

temp: how freely it writes. 0 for a question that has an answer, 0.8 when left out.
which: a few words with which the answer may begin. Then nothing is written, and the answer says how likely each of them is, as logarithms,
or null when this mlx_lm can't say that."""
import json
import sys

import mlx.core as mx
from mlx_lm import load, stream_generate
from mlx_lm.sample_utils import make_sampler

model = tokenizer = None


def likely(prompt, words):
    first = next(iter(stream_generate(model, tokenizer, prompt, max_tokens=1, sampler=make_sampler(temp=0))))
    try:
        return [first.logprobs[tokenizer.encode(word, add_special_tokens=False)[0]].item() for word in words]
    except Exception:  # whatever the reason is, it can't say it, and it is asked for the word instead
        return None


for line in sys.stdin:
    job = json.loads(line)
    if model is None and tokenizer is None:
        model, tokenizer = load(job["model"])
    mx.random.seed(job["seed"])
    # Gemma has no separate system role in every template, so send one message.
    prompt = tokenizer.apply_chat_template(
        [{"role": "user", "content": job["system"] + "\n\n" + job["user"]}], add_generation_prompt=True)
    answer = likely(prompt, job["which"]) if job.get("which") else "".join(part.text for part in stream_generate(
        model, tokenizer, prompt, max_tokens=job["max_tokens"], sampler=make_sampler(temp=job.get("temp", 0.8), top_p=0.95)))
    print("<<<ANSWER>>>" + json.dumps(answer), flush=True)
