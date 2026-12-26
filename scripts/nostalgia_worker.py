"""Runs one FLUX.2 klein edit with up to four pictures, see NostalgiaEdit in nostalgia_take.py.

The mflux Runner add-on starts a small program of its own for every picture, and allows two pictures there, though the model and the
tools under it take four. This starts that same program with the higher number. Nothing of the add-on is changed on disk.

Afterwards it writes down which pictures arrived and the most memory the model used, into the file that the job names as "report".
"""

import importlib.util
import json
from pathlib import Path

MOST = 4


def note(job):
    try:
        import mlx.core as mx
        from PIL import Image

        sizes = []
        for path in job["images"]:
            with Image.open(path) as picture:
                sizes.append(list(picture.size))
        Path(job["report"]).write_text(json.dumps({"pictures": sizes, "memory": mx.get_peak_memory()}))
    except Exception:  # The picture counts, not the note about it.
        pass


def main():
    job = json.loads(Path("job.json").read_text())
    spec = importlib.util.spec_from_file_location("runner_worker", job["worker"])
    worker = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(worker)
    load = worker._load_engine

    def with_more():
        engine = load()
        for command in engine.REGISTRY.model("flux2-klein-4b").commands:
            if command.task == "edit":
                object.__setattr__(command, "max_images", MOST)
        return engine

    worker._load_engine = with_more
    try:
        worker.main()
    finally:
        if job.get("report"):
            note(job)


if __name__ == "__main__":
    main()
