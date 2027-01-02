"""Convert the pinned U²-NetP graph for MediaPipe and Core ML. See README.md."""
import hashlib
import sys
import tempfile
from pathlib import Path

import onnx
import torch
from torch.nn import functional as F

SIDE = 192
SOURCE = "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8"


class Subject(torch.nn.Module):
    """Specialize the rembg export to its first output and a fixed image size."""

    def __init__(self, source: Path):
        super().__init__()
        if hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE:
            raise ValueError("Expected the original rembg u2netp.onnx")
        graph = onnx.load(source).graph
        weights = {w.name: torch.from_numpy(onnx.numpy_helper.to_array(w).copy()) for w in graph.initializer}
        self.register_buffer("mean", torch.tensor([0.485, 0.456, 0.406]).view(1, 1, 1, 3))
        self.register_buffer("std", torch.tensor([0.229, 0.224, 0.225]).view(1, 1, 1, 3))
        self.steps = []
        self.convs = torch.nn.ModuleDict()
        shapes = []
        for node in graph.node:
            op, key, inputs = node.op_type, node.output[0], list(node.input)
            attrs = {a.name: onnx.helper.get_attribute_value(a) for a in node.attribute}
            if op == "Conv":
                weight, bias = (weights[i] for i in inputs[1:])
                out, channels, kernel, _ = weight.shape
                layer = torch.nn.Conv2d(channels, out, kernel, padding=attrs["pads"][0], dilation=attrs["dilations"][0])
                layer.weight.data.copy_(weight)
                layer.bias.data.copy_(bias)
                self.convs[key] = layer
            elif op == "Shape":
                shapes.append(inputs[0])
                continue
            elif op == "Resize":
                # Each resize reads H and W from the skip connection and N,C from its own input.
                height, width, original = shapes
                assert height == width and original == inputs[0]
                shapes = []
                inputs = [original, height]
            elif op == "Concat" and attrs["axis"] == 0:
                continue
            elif op in ("Constant", "Slice", "Unsqueeze", "Cast", "Gather"):
                continue
            elif op not in ("Concat", "Add", "MaxPool", "Relu", "Sigmoid"):
                raise ValueError(op)
            self.steps.append((op, key, inputs))
            if key == graph.output[0].name:
                break

    def forward(self, photo):
        peak = torch.amax(photo, dim=(1, 2, 3), keepdim=True).clamp_min(1 / 255)
        values = {"input.1": ((photo / peak - self.mean) / self.std).permute(0, 3, 1, 2)}
        for op, key, inputs in self.steps:
            x = values[inputs[0]]
            if op == "Conv":
                y = self.convs[key](x)
            elif op == "Relu":
                y = F.relu(x)
            elif op == "MaxPool":
                y = F.max_pool2d(x, 2, ceil_mode=True)
            elif op == "Resize":
                y = F.interpolate(x, size=values[inputs[1]].shape[2:], mode="bilinear", align_corners=False)
            elif op == "Concat":
                y = torch.cat([values[i] for i in inputs], dim=1)
            elif op == "Add":
                y = x + values[inputs[1]]
            else:
                return torch.sigmoid(x).permute(0, 2, 3, 1)
            values[key] = y


def android(net, example, output):
    import litert_torch
    from segment_metadata import describe

    with tempfile.TemporaryDirectory() as work:
        raw = Path(work, "raw.tflite")
        litert_torch.convert(net, (example,)).export(str(raw))
        describe(raw, output / "subject.tflite", "U²-NetP, modified for Granea", "subject")


def ios(net, example, output):
    import coremltools as ct
    import numpy as np

    model = ct.convert(
        torch.jit.trace(net, example),
        convert_to="neuralnetwork",
        inputs=[ct.TensorType(name="photo", shape=example.shape, dtype=np.float32)],
        outputs=[ct.TensorType(name="subject", dtype=np.float32)],
    )
    spec = model.get_spec()
    shape = spec.description.output[0].type.multiArrayType.shape
    if not shape:
        shape.extend([1, SIDE, SIDE, 1])
    del spec.description.metadata.userDefined["com.github.apple.coremltools.conversion_date"]
    (output / "GraneaSubject.mlmodel").write_bytes(spec.SerializeToString(deterministic=True))


if __name__ == "__main__":
    platform, source, folder = sys.argv[1:]
    convert = {"android": android, "ios": ios}[platform]
    convert(Subject(Path(source)).eval(), torch.rand(1, SIDE, SIDE, 3), Path(folder))
