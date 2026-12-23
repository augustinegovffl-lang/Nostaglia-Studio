"""Runs the local Gemma 3 model once. Reads {model, system, user, seed} as JSON on stdin."""
import json
import sys

import mlx.core as mx
from mlx_lm import load, stream_generate
from mlx_lm.sample_utils import make_sampler

job = json.load(sys.stdin)
mx.random.seed(job["seed"])
model, tokenizer = load(job["model"])
# Gemma has no separate system role in every template, so send one message.
prompt = tokenizer.apply_chat_template(
    [{"role": "user", "content": job["system"] + "\n\n" + job["user"]}], add_generation_prompt=True)
text = "".join(part.text for part in stream_generate(
    model, tokenizer, prompt, max_tokens=job["max_tokens"], sampler=make_sampler(temp=0.8, top_p=0.95)))
print("<<<ANSWER>>>" + text)
