"""Three small nodes for ComfyUI: an LTX-2.3 clip that starts on one picture and ends on another, an LTX-2.3 clip that follows a rough
film frame by frame, and a FLUX.2 klein picture that is copied from up to four others.

The installed add-ons take less than the tools under them can do. The app copies this file to
ComfyUI/custom_nodes/nostalgia-studio/__init__.py, with nostalgia_worker.py beside it, before it starts ComfyUI. It downloads nothing.
"""

import json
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


def _follower():
    """The engine's pipeline for guide films, which can also begin with the last moment of the clip before."""
    from ltx_core_mlx.conditioning.types.latent_cond import VideoConditionByLatentIndex
    from ltx_pipelines_mlx.ic_lora import ICLoraPipeline
    from ltx_pipelines_mlx.utils.media_io import decode_video_by_frame, video_preprocess

    class Follower(ICLoraPipeline):
        before = None  # the end of the clip before: its last 1 + 8k pictures, as a film

        def _create_conditionings(self, images, video_conditioning, height, width, num_frames, **more):
            items = super()._create_conditionings(images, video_conditioning, height, width, num_frames, **more)
            if self.before is None:
                return items
            frames = video_preprocess(decode_video_by_frame(self.before), height, width)
            whole = 1 + 8 * ((frames.shape[2] - 1) // 8)
            latent = (more.get("video_encoder") or self.vae_encoder).encode(frames[:, :, frames.shape[2] - whole :])
            _, channels, count, high, wide = latent.shape
            tokens = latent.transpose(0, 2, 3, 4, 1).reshape(1, count * high * wide, channels)
            # It comes first, so that a picture for a later moment is not covered by it.
            return [VideoConditionByLatentIndex(frame_indices=list(range(count)), clean_latent=tokens, strength=1.0), *items]

    return Follower


class NostalgiaFollow:
    """A clip that does what a rough film shows. The app's own 3D stage draws that film, and the model makes it look real.

    plan, as JSON:
      loras     [[file, strength]]   the add-ons that taught the model to read such a film
      guides    [[film, strength]]   the rough film, or a film of how far away everything is
      pictures  [[file, frame, strength]]   how it looks at some moments. Frame 0 is the first one
      before    film or null         the last moment of the clip before, which this one goes on from
      passes    1: everything at full size. 2: first at half size, then large, with the rough film in both
    """

    CATEGORY = "Nostalgia Studio"
    FUNCTION = "make"
    OUTPUT_NODE = True
    RETURN_TYPES = ()

    @classmethod
    def INPUT_TYPES(cls):
        whole = lambda default: ("INT", {"default": default, "min": 0, "max": 0xFFFFFFFF})  # noqa: E731
        return {
            "required": {
                "model_dir": ("STRING", {"default": ""}),
                "prompt": ("STRING", {"multiline": True, "default": ""}),
                "plan": ("STRING", {"multiline": True, "default": "{}"}),
                "width": whole(576),
                "height": whole(1024),
                "num_frames": whole(97),
                "seed": whole(0),
                "frame_rate": ("FLOAT", {"default": 24.0}),
                "filename_prefix": ("STRING", {"default": "nostalgia-studio/clip"}),
            }
        }

    def make(self, model_dir, prompt, plan, width, height, num_frames, seed, frame_rate, filename_prefix):
        from ltx_pipelines_mlx.utils.types import ImageConditioningInput

        job = json.loads(plan)
        handle, video = tempfile.mkstemp(suffix=".mp4", prefix="nostalgia_")
        os.close(handle)
        # Worked into the 8-bit weights, most of a small add-on would be rounded away, so it runs beside them. Half precision inside the
        # layers is faster and looks the same. Both are read when the pipeline is made and when it loads, and only count for this clip.
        wanted = {"LTX2_LORA_MODE": "unfused", "LTX2_COMPUTE_DTYPE": "float16"}
        kept = {name: os.environ.get(name) for name in wanted}
        os.environ.update(wanted)
        try:
            pipeline = _follower()(model_dir, lora_paths=[tuple(x) for x in job.get("loras", [])], low_ram_streaming=True)
            pipeline.generate_audio = False  # the film gets its own sounds
            pipeline.before = job.get("before")
            two = job.get("passes") == 2
            pipeline.generate_and_save(
                prompt=prompt,
                output_path=video,
                video_conditioning=[tuple(x) for x in job.get("guides", [])],
                height=height,
                width=width,
                num_frames=num_frames,
                frame_rate=frame_rate,
                seed=seed,
                images=[ImageConditioningInput.at(file, frame, strength) for file, frame, strength in job.get("pictures", [])],
                single_stage=not two,
                stage_2_ic_lora=two,
            )
            folder, name, counter, subfolder, _ = folder_paths.get_save_image_path(filename_prefix, folder_paths.get_output_directory())
            filename = f"{name}_{counter:05}_.mp4"
            shutil.move(video, os.path.join(folder, filename))
        finally:
            for name, value in kept.items():
                if value is None:
                    os.environ.pop(name, None)
                else:
                    os.environ[name] = value
            if os.path.exists(video):
                os.remove(video)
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


NODE_CLASS_MAPPINGS = {"NostalgiaTake": NostalgiaTake, "NostalgiaFollow": NostalgiaFollow, "NostalgiaEdit": NostalgiaEdit}
NODE_DISPLAY_NAME_MAPPINGS = {
    "NostalgiaTake": "One take, from picture to picture",
    "NostalgiaFollow": "A clip that follows a rough film",
    "NostalgiaEdit": "A picture copied from up to four",
}
