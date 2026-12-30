"""Measures in clips what can be measured, without asking an AI model for its opinion. It says nothing about right or wrong: what the numbers
mean is decided in src/sight/index.js.

Reads JSON on stdin:
    ffmpeg   what reads the clips
    finder   what finds faces, or null
    same, looks         see faces.py, or null
    things, words       see things.py, or null
    people, points      see body.py, or null
    moments  the shares of a clip at which a thing is looked for
    own      {thing: {"says", "picture", "seen"}} for things out of somebody's own library, see things.py
    clips    [{"id", "file", "still": a single picture, "seconds", "model": the clean picture of the only person in it, or a list of them, or null,
             "things": what should be there, "first": the picture that it began with, when somebody has to be counted in it, or null,
             "feet": whether somebody may walk in it, "alike": pictures that somebody gave and where they are seen in it, see alike.py, or null, "faces": false when nobody asks for faces}]
and prints a line of JSON for each part of each clip, as soon as it is known: {"id", "part": "faces" | "things" | "body" | "alike", ...}. One part goes
through all clips before the next one begins, so that never more than one kind of network is in the memory. A part that fails says {"id",
"part", "failed"}, and the others go on."""
import json
import sys

import cv2


def main():
    job = json.load(sys.stdin)
    if job.get("cores"):
        cv2.setNumThreads(job["cores"])
    clips = job["clips"]

    def say(clip, part, told):
        print(json.dumps({"id": clip, "part": part, **told}), flush=True)

    def go(part, those, tool, measured):
        """The same tool for one clip after the other."""
        try:
            ready, why = tool() if those else None, None
        except Exception as err:  # a file that can't be read: nothing of this part can be told
            ready, why = None, err
        for clip in those:
            try:
                say(clip["id"], part, {"failed": str(why)[:300]} if why else measured(ready, clip))
            except Exception as err:
                say(clip["id"], part, {"failed": str(err)[:300]})

    def together(part, those, measured):
        """For what can only be told by looking at all of them."""
        left = {clip["id"] for clip in those}
        try:
            for clip, told in measured() if those else []:
                say(clip, part, told)
                left.discard(clip)
        except Exception as err:
            for clip in left:
                say(clip, part, {"failed": str(err)[:300]})

    if job.get("finder"):
        import faces
        those = [c for c in clips if c.get("faces", True)]
        together("faces", those, lambda: faces.look(faces.Faces(job["finder"], job.get("same"), job.get("looks")), job["ffmpeg"], those))
    if job.get("things"):
        import things
        those = [c for c in clips if c.get("things") or c.get("first")]
        together("things", those, lambda: things.look(things.Things(job["things"], job["words"]), job["ffmpeg"], those, job["moments"], job.get("own") or {}))
    if job.get("people") and job.get("points"):
        import body
        go("body", [c for c in clips if c.get("feet") and not c.get("still")], lambda: body.Body(job["people"], job["points"]), lambda tool, clip: body.look(tool, job["ffmpeg"], clip, job["moments"]))
    those = [c for c in clips if c.get("alike")]
    if those:
        import alike
        from pictures import pictures
        go("alike", those, lambda: None, lambda _, clip: alike.look(job["ffmpeg"], clip, pictures))


if __name__ == "__main__":
    main()
