"""Two small nodes for ComfyUI: an LTX-2.3 clip that starts on one picture and ends on another, and a FLUX.2 klein picture that is
copied from up to four others.

The installed add-ons take fewer pictures than the tools under them. The app copies this file to
ComfyUI/custom_nodes/nostalgia-studio/__init__.py, with nostalgia_worker.py beside it, before it starts ComfyUI. It downloads nothing.
"""

import os
import shutil
import sys
import tempfile
from pathlib import Path

import folder_paths
import numpy as np
from PIL import Image


def _save(picture):
    handle, path = tempfile.mkstemp(suffix=".png", prefix="nostalgia_")
    os.close(handle)
    Image.fromarray((picture[0].clamp(0, 1).cpu().numpy() * 255.0).astype(np.uint8)).save(path)
    return path


class NostalgiaTake:
    CATEGORY = "Nostalgia Studio"
    FUNCTION = "make"
    OUTPUT_NODE = True
    RETURN_TYPES = ()

    @classmethod
    def INPUT_TYPES(cls):
        whole = lambda default: ("INT", {"default": default, "min": 0, "max": 0xFFFFFFFF})  # noqa: E731
        return {
            "required": {
                "pipeline": ("LTX2MLX_PIPELINE",),
                "prompt": ("STRING", {"multiline": True, "default": ""}),
                "image": ("IMAGE",),
                "last": ("IMAGE",),
                "width": whole(448),
                "height": whole(832),
                "num_frames": whole(121),
                "seed": whole(0),
                "cfg_scale": ("FLOAT", {"default": 3.0}),
                "frame_rate": ("FLOAT", {"default": 24.0}),
                "filename_prefix": ("STRING", {"default": "nostalgia-studio/clip"}),
            }
        }

    def make(self, pipeline, prompt, image, last, width, height, num_frames, seed, cfg_scale, frame_rate, filename_prefix):
        from ltx_pipelines_mlx.utils.types import ImageConditioningInput

        files = [_save(image), _save(last)]
        handle, video = tempfile.mkstemp(suffix=".mp4", prefix="nostalgia_")
        os.close(handle)
        try:
            pipeline.generate_and_save(
                prompt=prompt,
                output_path=video,
                height=height,
                width=width,
                num_frames=num_frames,
                frame_rate=frame_rate,
                seed=seed,
                cfg_scale=cfg_scale,
                images=[ImageConditioningInput.at(files[0], 0, 1.0), ImageConditioningInput.last(files[1], 1.0)],
            )
            folder, name, counter, subfolder, _ = folder_paths.get_save_image_path(filename_prefix, folder_paths.get_output_directory())
            filename = f"{name}_{counter:05}_.mp4"
            shutil.move(video, os.path.join(folder, filename))
        finally:
            for file in [*files, video]:
                if os.path.exists(file):
                    os.remove(file)
        return {"ui": {"images": [{"filename": filename, "subfolder": subfolder, "type": "output"}], "animated": (True,)}}


class NostalgiaEdit:
    CATEGORY = "Nostalgia Studio"
    FUNCTION = "make"
    RETURN_TYPES = ("IMAGE",)

    @classmethod
    def INPUT_TYPES(cls):
        whole = lambda default: ("INT", {"default": default, "min": 0, "max": 0xFFFFFFFF})  # noqa: E731
        return {
            "required": {
                "pipeline": ("MFLUX_RUNNER_Q8",),
                "prompt": ("STRING", {"multiline": True, "default": ""}),
                "width": whole(672),
                "height": whole(1248),
                "steps": whole(4),
                "seed": whole(0),
                "image": ("IMAGE",),
            },
            "optional": {f"image_{n}": ("IMAGE",) for n in (2, 3, 4)},
        }

    @classmethod
    def IS_CHANGED(cls, **_):
        return float("nan")  # a picture that is asked for again is made again

    def make(self, pipeline, prompt, width, height, steps, seed, image, image_2=None, image_3=None, image_4=None):
        # The add-on's own parts, found through the model that it handed over, whatever its folder is called.
        base = type(pipeline).__module__.rsplit(".", 1)[0]
        part = lambda name: sys.modules[f"{base}.{name}"]  # noqa: E731
        shared, runner, engine = part("comfy_nodes.execution"), part("runner"), part("engine")
        if error := part("runtime").runtime_error():
            raise RuntimeError(error)
        images = [shared.rgb(t) for t in (image, image_2, image_3, image_4) if t is not None]
        job = dict(vars(pipeline), task="edit", prompt=prompt, width=width, height=height, steps=steps, seed=seed,
                   source_size=images[0].size, worker=str(runner.WORKER))
        # Everything but the number of pictures is checked by the add-on itself.
        command, job["steps"] = engine.REGISTRY.plan(job, min(2, len(images)))
        engine.REGISTRY.check_files(job, command)
        bar = shared.ProgressBar(job["steps"] + 2)
        handle, report = tempfile.mkstemp(suffix=".json", prefix="nostalgia_")
        os.close(handle)
        job["report"] = report
        own = runner.WORKER
        runner.WORKER = Path(__file__).with_name("nostalgia_worker.py")
        try:
            made = runner.run(job, shared.nodes.before_node_execution, bar.update_absolute, images)
            text = Path(report).read_text()
        finally:
            runner.WORKER = own
            os.remove(report)
        # The app reads the note from the history of ComfyUI.
        return {"ui": {"report": [text]}, "result": (shared.as_image(made),)}


NODE_CLASS_MAPPINGS = {"NostalgiaTake": NostalgiaTake, "NostalgiaEdit": NostalgiaEdit}
NODE_DISPLAY_NAME_MAPPINGS = {"NostalgiaTake": "One take, from picture to picture", "NostalgiaEdit": "A picture copied from up to four"}
