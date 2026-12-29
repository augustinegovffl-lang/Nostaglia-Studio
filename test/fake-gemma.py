"""Stand-in for mlx_lm, the free writer. It answers every question from answer.txt, one JSON object with "shots", and writes down
what it was asked in asked.txt."""
import json
import os
import re

HERE = os.path.join(os.path.dirname(__file__), "..")


class Tokenizer:
    def apply_chat_template(self, messages, add_generation_prompt):
        return messages[0]["content"]

    def encode(self, word, add_special_tokens):
        return [word]


class Sure(float):
    def item(self):
        return float(self)


class Part:
    # How sure it is of the first word: of two stories it always likes the one that it reads first, and otherwise it is sure of what it says.
    def __init__(self, text):
        self.text = text
        said = "B" if text == "B" else "A"
        self.logprobs = {word: Sure(-0.1 if (said == word if word in "AB" else text.startswith(word)) else -2.4) for word in ("A", "B", "1", "2", "Yes", "yes", "No", "no")}


def load(model):
    with open(os.path.join(HERE, "loaded.txt"), "a") as f:
        f.write("once ")
    return None, Tokenizer()


def stream_generate(model, tokenizer, prompt, **k):
    falls = os.path.join(HERE, "falls.txt")  # how often it still falls over in the middle of an answer
    left = int(open(falls).read()) if os.path.exists(falls) else 0
    if left:
        with open(falls, "w") as f:
            f.write(str(left - 1))
        raise MemoryError("not enough memory")
    with open(os.path.join(HERE, "answer.txt")) as f:
        text = f.read()
    with open(os.path.join(HERE, "asked.txt"), "a") as f:
        f.write(prompt + "\n<<<END>>>\n")
    yield Part(answer(prompt, text))


def answer(prompt, text):
    if "Write a plan" in prompt:  # a town story: first only its lines
        lines = re.findall(r'"line":"([^"]*)"', text)
        return "\n".join(f"{i + 1}. {'' if i or l.startswith('In this town') else 'In this town, '}{l}" for i, l in enumerate(lines))
    if "only one of them is made" in prompt and "\nVideo B: " in prompt:  # which of two ways to tell an idea: the one with a word from "likes" in it
        one, two = [any(word in way for word in (read(text) or {}).get("likes", [])) for way in prompt.split("Video A: ")[1].split("\nVideo B: ")]
        return "B" if two and not one else "A"
    if "only one of them is made" in prompt:  # which of several stories is the best: the one that is read first
        return "Order: " + ", ".join(re.findall(r"^Story ([A-H])$", prompt, re.M)) + "\nWhy: its end is a surprise"
    if "you find five very different ways" in prompt:  # "ways" in the answer: how the idea could be told
        return "\n".join(f"{n}. {way}" for n, way in enumerate((read(text) or {}).get("ways", []), 1)) or "I have no idea."
    if "You think up very short vertical videos" in prompt:  # "ideas" in the answer: what it thinks up
        return "\n".join(f"{n}. {idea}" for n, idea in enumerate((read(text) or {}).get("ideas", []), 1)) or "I have no idea."
    if "You write the first line of short vertical videos" in prompt:  # "openings" in the answer
        if read(text) is None:
            return text
        return "\n".join(f"{n}. {line}" for n, line in enumerate(read(text).get("openings", []), 1)) or "None."
    if "You write the last line of very short stories" in prompt:  # "endings" in the answer
        return "\n".join(f"{n}. {line}" for n, line in enumerate((read(text) or {}).get("endings", []), 1)) or "None."
    if "You write the last line of short videos" in prompt:  # "lasts" in the answer: other last lines for a story
        return "\n".join(f"{n}. {line}" for n, line in enumerate((read(text) or {}).get("lasts", []), 1)) or "None."
    if "Answer with one number, 1 or 2." in prompt:  # which of two texts it likes more: the one with a word from "likes" in it, or the longer one
        one, two = [part.lower() for part in re.split(r"^\w+ 2: ", re.split(r"^\w+ 1: ", prompt, flags=re.M)[1], flags=re.M)]
        given = read(text) or {}
        score = lambda part: (sum(word in part for word in given.get("likes", [])), len(part))
        return "1" if score(one) >= score(two) else "2"
    if "Does the last sentence" in prompt:  # does it touch anybody, when it has a word from "touching", and is it true, without one from "untrue"
        last, given = prompt.split("\n\nDoes the last sentence")[0].rsplit("\n- ", 1)[1], read(text) or {}
        return "Yes" if any(word in last for word in given.get("touching", [])) or "true for this story" in prompt and not any(word in last for word in given.get("untrue", [])) else "No"
    if "You hear the words of one video." in prompt:  # would anybody watch it to the end: not one with words from "dull" in it
        dull = any(words in prompt for words in (read(text) or {}).get("dull", []))
        return "Yes" if dull == ("only a list" in prompt) else "No"
    if "Answer with one word" in prompt:  # what is asked about a whole story: "says" in the answer, by a few words of the question
        for words, said in {"different at the end": "Yes", "just stop in the middle": "No", "Which feeling": "Warmth", **(read(text) or {}).get("says", {})}.items():
            if words in prompt:
                return said
    if "You scroll through short videos" in prompt:  # somebody who only hears the lines
        asked = re.findall(r"^([A-Z][a-z]+): ", prompt.split("with a few words each:")[1], re.M)
        said = {"Who": "two sisters", "Want": "to build a fort", "Problem": "the rain", "Change": "the fort stands", "Bored": "none"}
        return "\n".join(f"{name}: {said.get(name, 'they build a fort')}" for name in asked)
    if "You direct the actor" in prompt:  # how every line of a town story is said
        count = len(re.findall(r"^\d+\. ", prompt.split("The new story:")[1], re.M))
        return "\n".join(f"{i + 1}. {['calm, as if normal', 'dry', 'whispering'][i % 3]}" for i in range(count))
    if "Is it a story about what was asked for" in prompt:  # "about" in the answer: "yes" or "no"
        return (read(text) or {}).get("about", "no")
    if "You correct single lines" in prompt:  # "mend" in the answer: what it writes instead of the faulty ones
        return "\n".join(f"{n}. {line}" for n, line in json.loads(text).get("mend", {}).items())
    # The two questions of a planned video, see src/production.
    question = re.search(r"(plan, and then|storyboard with|Now write) exactly (\d+)", prompt)
    made = question and read(text)
    if not made:
        return text
    if question[1].startswith("storyboard"):
        return board(next(({**made, **d} for d in made.get("drafts", []) if d["shots"][0]["line"] in prompt), made), prompt)
    return plan(draft(made, prompt), prompt)


# "drafts" in the answer: what is different in the first, the second and the third story that it writes for one video, such as their "shots".
# It gets the very same question for each of them. Any other one is about the story that it wrote last.
TOLD = {"question": None, "n": -1}


def draft(made, prompt):
    if not made.get("drafts"):
        return made
    for d in made["drafts"]:  # "after" in one of them: words of the question that it is the answer to
        if d.get("after") and d["after"] in prompt:
            return {**made, **d}
    if TOLD["question"] in (None, prompt):
        TOLD.update(question=prompt, n=TOLD["n"] + 1)
    return {**made, **made["drafts"][min(TOLD["n"], len(made["drafts"]) - 1)]}


def read(text):
    try:
        return json.loads(re.sub(r",(\s*[\]}])", r"\1", text[text.index("{"):text.rindex("}") + 1]))
    except ValueError:
        return None


# "who" and "plan" in the answer say who the story is about and what happens. Without them it is about two sisters.
def plan(made, prompt):
    shots = made["shots"]
    who = made.get("who") or ["my sister = a girl of nine with brown plaits and yellow pyjamas"]
    idea = prompt.rsplit("Idea: ", 1)[1].split("\n")[0]
    parts = {
        "Title": made.get("title", ""), "Want": f"{idea[:80]}, before the evening comes", "Obstacle": f"{shots[0].get('line') or shots[0]['picture']} and nothing helps",
        "Worse": "the roof falls on the lamp and the lamp goes out", "Turn": "somebody holds the roof up with a broom",
        "Ending": f"{shots[-1].get('line') or shots[-1]['picture']} at last", "Feeling": "warm", **made.get("plan", {}),
    }
    # A story that is built in another way asks for other parts. They get the same texts, in the same order.
    texts = [text for name, text in parts.items() if name not in ("Title", "Feeling")]
    asked = re.findall(r"^- ([A-Z][a-z]+): ", prompt.split("The plan is one line for each part")[1].split("The lines:")[0], re.M)
    for i, name in enumerate(n for n in asked if n not in ("Title", "Who", "Also", "Feeling")):
        parts.setdefault(name, texts[min(i, len(texts) - 1)])
    people = [f"Who: {who[0]}", *[f"Also: {w}" for w in who[1:]]]
    lines = [f"{i + 1}. [{s.get('say') or ['calm', 'quick', 'soft'][i % 3]}] {s.get('line') or s['picture']}" for i, s in enumerate(shots)]
    first = [f"Title: {parts.pop('Title')}", *people, *[f"{k}: {v}" for k, v in parts.items()]]
    # "halfway" in the answer: it stops after the plan, as the real one often does, and writes the lines when it is asked for them.
    if made.get("halfway"):
        return "\n".join(lines if "Now write exactly" in prompt else first)
    return "\n".join([*first, "", *lines])


def board(made, prompt):
    listed = [l[2:].split(":")[0] for l in prompt.rsplit("The characters:\n", 1)[1].split("\n\n")[0].split("\n") if l.startswith("- ")]
    places = made.get("places") or [{"name": "the living room", "looks": "a living room with a brown sofa, a tall lamp and grey rain light from the window"}]
    scenes = []
    for i, shot in enumerate(made["shots"]):
        scenes.append({
            "line": i + 1, "place": places[0]["name"], "who": [w for w in listed if w.lower() in shot["picture"].lower()], "things": [{"what": "a blanket", "where": "on the sofa"}],
            "start": shot["picture"], "action": shot.get("motion", ""), "end": f"The {['lamp', 'sofa', 'window'][i % 3]} is covered by now.",
            "size": ["wide", "medium", "close"][i % 3], "camera": "still", "why": "", "feeling": "calm", "sound": "rain", **shot.get("scene", {}),
        })
    return json.dumps({"year": made.get("year"), "places": places, "others": [], "scenes": scenes})
