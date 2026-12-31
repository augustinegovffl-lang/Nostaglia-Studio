"""Stand-in for scripts/look_closely.py. It answers from a file, and writes down what it was asked next to it."""
import json
import struct
import sys
import time


def size(picture):
    with open(picture, "rb") as f:
        return struct.unpack(">II", f.read(24)[16:])


job = json.load(sys.stdin)
with open(sys.argv[1]) as f:
    known = json.load(f)
# "then" in the answers: what it sees the next times that it looks, one list of scenes for each time.
if known.get("then"):
    with open(sys.argv[1], "w") as f:
        json.dump({**known, "scenes": known["then"][0], "then": known["then"][1:]}, f)
with open(sys.argv[1] + ".job", "a") as f:
    f.write(json.dumps({**job, "there": [size(p) for look in job["looks"] for p in look["pictures"]]}) + "\n")
for look in job["looks"]:
    # Somebody's own thing in its own picture. "own" in the answers: {the question: what it says}.
    if look["id"].startswith("own "):
        for ask in look["asks"]:
            print(json.dumps({"look": look["id"], "ask": ask["id"], "answer": known.get("own", {}).get(ask["text"], "Yes."), "sure": {}, "seconds": 1.5}), flush=True)
        continue
    n = int(look["id"].split(" ")[0])
    if n == known.get("stops"):
        time.sleep(60)
    if n == known.get("fails"):
        raise SystemExit("not enough memory")
    time.sleep(known.get("slow", 0))
    scene = known.get("by", {}).get(look["id"]) or known["scenes"][n]  # "by": the answer to one certain look
    for ask in look["asks"]:
        living = ask["id"] == "living"
        answer = json.dumps(scene["living"]) if living else scene.get("face", "Yes.") if ask["id"] == "face" else scene["things"][int(ask["id"].split(" ")[1])]
        more = 2.5 if answer.lower().startswith("yes") else -2.5 if answer.lower().startswith("no") else None
        print(json.dumps({"look": look["id"], "ask": ask["id"], "answer": answer, "more": more, "sure": scene.get("sure", {}) if living else {}, "seconds": 1.5}), flush=True)
