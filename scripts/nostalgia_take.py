"""One small node for ComfyUI: an LTX-2.3 clip that starts on one picture and ends on another.

The installed LTX-2 MLX add-on only takes a starting picture, though the video tools under it take more. The app copies this file to
ComfyUI/custom_nodes/nostalgia-studio/__init__.py before it starts ComfyUI. It downloads nothing.
"""

import os
import shutil
import tempfile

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


NODE_CLASS_MAPPINGS = {"NostalgiaTake": NostalgiaTake}
NODE_DISPLAY_NAME_MAPPINGS = {"NostalgiaTake": "One take, from picture to picture"}
