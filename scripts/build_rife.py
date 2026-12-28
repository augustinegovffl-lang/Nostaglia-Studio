"""How models/rife-4.25.onnx was made, for the next version of RIFE. The app never runs this.

    pip install onnx numpy
    python3 scripts/build_rife.py rife_v4.25.safetensors models/rife-4.25.onnx

The weights are the official ones of Practical-RIFE 4.25 (https://github.com/hzwer/Practical-RIFE, MIT licence), as ComfyUI offers them:
https://huggingface.co/Comfy-Org/Frame-Interpolation. They are stored in half precision, which changes no pixel by more than one level.
The network is written down as it is in that project, for OpenCV, so nothing else has to be installed.

Inputs: input (1, 6, H, W), the pictures before and after, from 0 to 1. time (1, 1, H, W), how far on between them, from 0 to 1.
grid (1, 2, H, W), where every pixel is, from -1 to 1. per (1, 2, 1, 1), how much of that one pixel is. H and W divide by 64.
"""
import json
import struct
import sys

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

source, target = sys.argv[1:3]
data = open(source, "rb").read()
start = struct.unpack("<Q", data[:8])[0]
weights = {
    name: np.frombuffer(data[8 + start + about["data_offsets"][0]:8 + start + about["data_offsets"][1]], np.float32).reshape(about["shape"])
    for name, about in json.loads(data[8:8 + start]).items() if name != "__metadata__"
}

nodes, fixed, count = [], {}, 0


def op(kind, inputs, outputs=1, **more):
    global count
    names = [f"t{count + i + 1}" for i in range(outputs)]
    count += outputs
    nodes.append(helper.make_node(kind, inputs, names, **more))
    return names if outputs > 1 else names[0]


def constant(value, name=None):
    name = name or f"c{len(fixed)}"
    fixed[name] = np.asarray(value)
    return name


def weight(name):
    if name not in fixed and weights[name].size > 64:
        fixed[f"{name}_half"] = weights[name].astype(np.float16)
        nodes.insert(0, helper.make_node("Cast", [f"{name}_half"], [name], to=TensorProto.FLOAT))
    elif name not in fixed:
        fixed[name] = weights[name]
    return name


used = set()


def pair(name):
    if name not in used:
        used.add(name)
        weight(f"{name}.weight"), weight(f"{name}.bias")
    return [f"{name}.weight", f"{name}.bias"]


def leaky(x):
    return op("LeakyRelu", [x], alpha=0.2)


def conv(x, name, stride=1):
    return op("Conv", [x, *pair(name)], kernel_shape=[3, 3], strides=[stride] * 2, pads=[1] * 4)


def double(x, name):
    return op("ConvTranspose", [x, *pair(name)], kernel_shape=[4, 4], strides=[2, 2], pads=[1] * 4)


def join(*parts):
    return op("Concat", list(parts), axis=1)


def split(x, sizes):
    return op("Split", [x, constant(np.array(sizes, np.int64))], len(sizes), axis=1)


def times(x, value):
    return x if value == 1 else op("Mul", [x, constant(np.array(value, np.float32))])


def resize(x, scale):
    if scale == 1:
        return x
    return op("Resize", [x, "", constant(np.array([1, 1, scale, scale], np.float32))], mode="linear", coordinate_transformation_mode="half_pixel")


# What there is to see in a picture.
def encode(x):
    x = leaky(conv(x, "encode.cnn0", 2))
    x = leaky(conv(x, "encode.cnn1"))
    return double(leaky(conv(x, "encode.cnn2")), "encode.cnn3")


# One look at how everything moves, from coarse to fine. Returns the movement, what hides what, and what it noticed.
def look(number, x, flow, scale):
    name = f"blocks.{number}"
    x = resize(x, 1 / scale)
    if flow:
        x = join(x, times(resize(flow, 1 / scale), 1 / scale))
    x = leaky(conv(x, f"{name}.conv0.0.0", 2))
    x = leaky(conv(x, f"{name}.conv0.1.0", 2))
    for i in range(8):
        layer = f"{name}.convblock.{i}"
        if f"{layer}.beta" not in fixed:
            weight(f"{layer}.beta")
        x = leaky(op("Add", [op("Mul", [conv(x, f"{layer}.conv"), f"{layer}.beta"]), x]))
    x = resize(op("DepthToSpace", [double(x, f"{name}.lastconv.0")], blocksize=2, mode="CRD"), scale)
    flow, mask, noticed = split(x, [4, 1, 8])
    return times(flow, scale), mask, noticed


def moved(x, flow):
    where = op("Transpose", [op("Add", ["grid", op("Mul", [flow, "per"])])], perm=[0, 2, 3, 1])
    return op("GridSample", [x, where], mode="bilinear", padding_mode="border", align_corners=1)


before, after = split("input", [3, 3])
seen = [encode(before), encode(after)]
flow, mask, noticed = look(0, join(before, after, *seen, "time"), None, 16)
for number, scale in [(1, 8), (2, 4), (3, 2), (4, 1)]:
    there, back = split(flow, [2, 2])
    more, mask, noticed = look(number, join(moved(before, there), moved(after, back), moved(seen[0], there), moved(seen[1], back), "time", mask, noticed), flow, scale)
    flow = op("Add", [flow, more])
there, back = split(flow, [2, 2])
share = op("Sigmoid", [mask])
rest = op("Sub", [constant(np.array(1, np.float32)), share])
nodes.append(helper.make_node("Add", [op("Mul", [moved(before, there), share]), op("Mul", [moved(after, back), rest])], ["output"]))


def value(name, shape):
    return helper.make_tensor_value_info(name, TensorProto.FLOAT, shape)


graph = helper.make_graph(
    nodes, "rife", [value("input", [1, 6, "H", "W"]), value("time", [1, 1, "H", "W"]), value("grid", [1, 2, "H", "W"]), value("per", [1, 2, 1, 1])],
    [value("output", [1, 3, "H", "W"])], [numpy_helper.from_array(v, k) for k, v in fixed.items()])
model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 17)])
model.ir_version = 8
onnx.checker.check_model(model)
onnx.save(model, target)
