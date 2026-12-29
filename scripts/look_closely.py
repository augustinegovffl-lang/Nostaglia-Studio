"""Lets the Gemma 3 model of this Mac look at pictures and answer small questions about them.

The installed files of Gemma 3 already hold the part that sees. mlx_lm only reads text and leaves that part out, so it is built here
from the same files, and nothing has to be downloaded.

Reads as JSON on stdin: {model, looks: [{id, pictures: [path, ...], asks: [{id, text, most, each}]}]}
The pictures of one look are read once, and every question about them is answered on its own, without knowing the other answers.
    each  a second question about everybody that the answer lists as "who", with {who} in it. In dark pictures the model makes somebody
          up now and then, to have more than one in its list, and says so when it is asked for that one alone
Prints one line of JSON for every answer as soon as it is there: {look, ask, answer, more, sure: {who: answer}, seconds}
    more  how much likelier the answer begins with yes than with no, as a logarithm, or null when that can't be said. Its word is only
          whatever is a little likelier, and it says yes easily, so this number tells more
"""
import glob
import json
import os
import re
import sys
import time

import mlx.core as mx
import mlx.nn as nn
import numpy as np

SIDE, PATCH, EACH = 896, 14, 256  # pixels, pixels, and how many words a picture counts as
EYES = ("vision_tower.vision_model.", "multi_modal_projector.")


# ---------- The part that sees ----------
def eye_weights(folder):
    """What belongs to the eyes, by its short name. The rest of the files is never read into memory."""
    found = {}
    for file in sorted(glob.glob(os.path.join(folder, "*.safetensors"))):
        for name, value in mx.load(file).items():
            for start in EYES:
                if start in name:
                    found[name.split(start, 1)[1]] = value
    if "post_layernorm.weight" not in found:
        raise SystemExit("This copy of Gemma 3 has no eyes.")
    return found


class Eyes:
    """SigLIP with 27 layers, and the step that turns what it sees into words for Gemma."""

    def __init__(self, weights):
        self.w = weights
        self.layers = 1 + max(int(name.split(".")[2]) for name in weights if name.startswith("encoder.layers."))
        self.type = weights["post_layernorm.weight"].dtype

    def full(self, x, name):
        return x @ self.w[f"{name}.weight"].T + self.w[f"{name}.bias"]

    def norm(self, x, name):
        return mx.fast.layer_norm(x, self.w[f"{name}.weight"], self.w[f"{name}.bias"], 1e-6)

    def layer(self, x, at):
        count, words, size = x.shape
        y = self.norm(x, f"{at}.layer_norm1")
        q, k, v = (self.full(y, f"{at}.self_attn.{n}_proj").reshape(count, words, 16, -1).transpose(0, 2, 1, 3) for n in "qkv")
        y = mx.fast.scaled_dot_product_attention(q, k, v, scale=q.shape[-1] ** -0.5)
        x = x + self.full(y.transpose(0, 2, 1, 3).reshape(count, words, size), f"{at}.self_attn.out_proj")
        y = nn.gelu_approx(self.full(self.norm(x, f"{at}.layer_norm2"), f"{at}.mlp.fc1"))
        return x + self.full(y, f"{at}.mlp.fc2")

    def __call__(self, picture):
        """picture: SIDE x SIDE x 3, from -1 to 1. Gives EACH x the size of Gemma's words."""
        x = mx.conv2d(picture[None].astype(self.type), self.w["embeddings.patch_embedding.weight"], stride=PATCH)
        x = (x + self.w["embeddings.patch_embedding.bias"]).reshape(1, -1, x.shape[-1]) + self.w["embeddings.position_embedding.weight"]
        for n in range(self.layers):
            x = self.layer(x, f"encoder.layers.{n}")
            mx.eval(x)  # one layer at a time, so that it never needs much memory
        x = self.norm(x, "post_layernorm")
        # 64 x 64 small squares become 16 x 16.
        many, few = SIDE // PATCH, int(EACH ** 0.5)
        x = x.reshape(few, many // few, few, many // few, -1).astype(mx.float32).mean((1, 3)).reshape(EACH, -1)
        x = mx.fast.rms_norm(x, 1 + self.w["mm_soft_emb_norm.weight"].astype(mx.float32), 1e-6)
        return x @ self.w["mm_input_projection_weight"].astype(mx.float32)


def load_picture(file):
    from PIL import Image

    with Image.open(file) as image:
        small = image.convert("RGB").resize((SIDE, SIDE), Image.BILINEAR)
    return mx.array(np.asarray(small, dtype=np.float32) / 127.5 - 1)


# ---------- The part that reads and answers ----------
def masks(before, blocks, window):
    """Who may look at whom: every word at the ones before it, and the words of one picture at each other.

    before: how many words were read already. blocks: for every new word the number of its picture, or -1.
    """
    new = len(blocks)
    rows, columns = np.arange(before, before + new)[:, None], np.arange(before + new)[None]
    pictures = np.concatenate([np.full(before, -1), blocks])
    whole = (columns <= rows) | ((pictures[None] == np.asarray(blocks)[:, None]) & (np.asarray(blocks)[:, None] >= 0))
    return mx.array(whole)[None, None], mx.array(whole & (rows < columns + window))[None, None]


class Reader:
    def __init__(self, model):
        from mlx_lm.models.cache import KVCache

        self.text = getattr(model, "language_model", model)
        self.core = self.text.model
        self.size = self.core.args.hidden_size
        self.window = getattr(self.core.args, "sliding_window", 1024)
        self.every = getattr(self.core.args, "sliding_window_pattern", 6)
        self.kept = [KVCache() for _ in self.core.layers]

    def read(self, parts):
        """parts: lists of word numbers, and pictures as Eyes gives them. Gives how likely every next word is."""
        rows, blocks = [], []
        for n, part in enumerate(parts):
            if isinstance(part, list):
                words = self.core.embed_tokens(mx.array(part)[None])[0]
                rows.append(words * mx.array(self.size ** 0.5, mx.bfloat16).astype(words.dtype))
                blocks += [-1] * len(part)
            else:
                rows.append(part)
                blocks += [n] * part.shape[0]
        kind = next((r.dtype for r, p in zip(rows, parts) if isinstance(p, list)), mx.float32)
        x = mx.concatenate([r.astype(kind) for r in rows])[None]
        far, near = masks(self.kept[0].offset, np.asarray(blocks), self.window)
        for n, (layer, kept) in enumerate(zip(self.core.layers, self.kept)):
            x = layer(x, far if (n + 1) % self.every == 0 else near, kept)
        x = self.core.norm(x[:, -1:])
        out = self.core.embed_tokens.as_linear(x) if getattr(self.text, "tie_word_embeddings", False) else self.text.lm_head(x)
        mx.eval(out, [k.state for k in self.kept])
        return out[0, -1]

    def forget(self, upto):
        for kept in self.kept:
            kept.trim(kept.offset - upto)


def listed(answer):
    """Everybody in a list of the model, once each: ["a dog", "people"]."""
    names = [re.sub(r"^(an?|the) ", "", who.strip().lower()) for who in re.findall(r'"who"\s*:\s*"([^"]{2,40})"', answer)]
    return {who: who if re.search(r"(s|people|children|men|mice|geese)$", who) else f"{'an' if who[0] in 'aeiou' else 'a'} {who}" for who in names if who}


def main():
    job = json.load(sys.stdin)
    from mlx_lm import load

    model, tokenizer = load(job["model"])
    words = lambda text: tokenizer.encode(text, add_special_tokens=False)
    eyes, reader = Eyes(eye_weights(job["model"])), Reader(model)
    ends = {tokenizer.eos_token_id, *words("<end_of_turn>")}
    yes, no = ([words(word)[0] for word in both] for both in (("Yes", "yes"), ("No", "no")))

    def more_yes(likely):
        try:
            said = likely.astype(mx.float32)
            return round((mx.max(said[mx.array(yes)]) - mx.max(said[mx.array(no)])).item(), 2)
        except Exception:  # then its word has to do
            return None

    for look in job["looks"]:
        began = time.time()
        reader.forget(0)
        parts = [[tokenizer.bos_token_id, *words("<start_of_turn>user\n")]]
        for n, file in enumerate(look["pictures"]):
            parts += [words(f"{'Picture ' + str(n + 1) + ':' if len(look['pictures']) > 1 else ''}\n\n<start_of_image>"), eyes(load_picture(file)), words("<end_of_image>\n\n")]
        reader.read(parts)
        seen = reader.kept[0].offset

        def answer(text, most):
            likely = reader.read([words(f"{text}<end_of_turn>\n<start_of_turn>model\n")])
            more = more_yes(likely)
            said = []
            for _ in range(most):
                word = int(mx.argmax(likely))
                if word in ends:
                    break
                said.append(word)
                likely = reader.read([[word]])
            reader.forget(seen)
            return tokenizer.decode(said).strip(), more

        for ask in look["asks"]:
            said, more = answer(ask["text"], ask.get("most", 80))
            sure = {who: answer(ask["each"].replace("{who}", one), 4)[0] for who, one in listed(said).items()} if "each" in ask else {}
            print(json.dumps({"look": look["id"], "ask": ask["id"], "answer": said, "more": more, "sure": sure, "seconds": round(time.time() - began, 1)}), flush=True)
            began = time.time()


if __name__ == "__main__":
    main()
