"""Rebuilds ../android/src/main/assets/depth.tflite from Depth Anything V2 Small. See README.md.

  uv run --python 3.12 --index-strategy unsafe-best-match --extra-index-url https://download.pytorch.org/whl/cpu \
    --with litert-torch==0.12.0 --with ai-edge-quantizer==0.5.0 --with mediapipe==1.5.0 --with torch==2.16.0+cpu \
    --with transformers==5.27.1 prepare_depth.py <folder with config.json and model.safetensors> <output directory>
"""
import sys
import tempfile
import zipfile
from pathlib import Path

import flatbuffers
import litert_torch
import numpy as np
import torch
from ai_edge_quantizer import qtyping, quantizer
from mediapipe.tasks.metadata import metadata_schema_py_generated as meta
from mediapipe.tasks.metadata import schema_py_generated as schema
from transformers import DepthAnythingForDepthEstimation

SIDE = 392  # 28 patches of 14 pixels. The model was trained at 518, which takes 75 % longer.


class Nearness(torch.nn.Module):
    """Takes RGB from 0 to 1, height by width by channel. Returns nearness as a share of the closest place."""

    def __init__(self, folder: str):
        super().__init__()
        self.net = DepthAnythingForDepthEstimation.from_pretrained(folder, attn_implementation="eager").eval()
        self.register_buffer("mean", torch.tensor([0.485, 0.456, 0.406]).view(1, 1, 1, 3))
        self.register_buffer("std", torch.tensor([0.229, 0.224, 0.225]).view(1, 1, 1, 3))
        # The position of every patch only depends on the input size, so it is worked out once, here.
        embeddings = self.net.backbone.embeddings
        patches = torch.zeros(1, (SIDE // 14) ** 2 + 1, 384)
        with torch.no_grad():
            positions = embeddings.interpolate_pos_encoding(patches, SIDE, SIDE).clone()
        embeddings.interpolate_pos_encoding = lambda *_: positions

    def forward(self, photo):
        pixels = ((photo - self.mean) / self.std).permute(0, 3, 1, 2)
        nearness = self.net(pixel_values=pixels).predicted_depth.reshape(1, SIDE, SIDE, 1)
        return nearness / torch.clamp(torch.amax(nearness, dim=(1, 2, 3), keepdim=True), min=1e-3)


def shrink(source: Path, target: Path):
    """8-bit convolutions and 4-bit matrices in blocks of 32. One scale per row of a matrix distorts the distances."""
    q = quantizer.Quantizer(str(source))

    def config(bits, granularity):
        weights = qtyping.TensorQuantizationConfig(num_bits=bits, symmetric=True, granularity=granularity)
        return qtyping.OpQuantizationConfig(
            weight_tensor_config=weights, compute_precision=qtyping.ComputePrecision.INTEGER, explicit_dequantize=False
        )

    names, granularity = qtyping.TFLOperationName, qtyping.QuantGranularity
    for operation in (names.CONV_2D, names.CONV_2D_TRANSPOSE, names.DEPTHWISE_CONV_2D):
        q.update_quantization_recipe(
            regex=".*", operation_name=operation, op_config=config(8, granularity.CHANNELWISE),
            algorithm_key="min_max_uniform_quantize",
        )
    q.update_quantization_recipe(
        regex=".*", operation_name=names.FULLY_CONNECTED, op_config=config(4, granularity.BLOCKWISE_32), algorithm_key="OCTAV"
    )
    q.quantize().export_model(str(target), overwrite=True)


def describe(source: Path, target: Path):
    """MediaPipe's image segmenter needs to know the range of the input and that there is one output class."""
    unit = meta.ProcessUnitT()
    unit.optionsType, unit.options = meta.ProcessUnitOptions.NormalizationOptions, meta.NormalizationOptionsT()
    unit.options.mean, unit.options.std = [0.0], [255.0]
    photo = meta.TensorMetadataT()
    photo.name, photo.processUnits, photo.content = "photo", [unit], meta.ContentT()
    photo.content.contentPropertiesType = meta.ContentProperties.ImageProperties
    photo.content.contentProperties = meta.ImagePropertiesT()
    photo.content.contentProperties.colorSpace = meta.ColorSpaceType.RGB
    labels = meta.AssociatedFileT()
    labels.name, labels.type = "labels.txt", meta.AssociatedFileType.TENSOR_AXIS_LABELS
    nearness = meta.TensorMetadataT()
    nearness.name, nearness.associatedFiles = "nearness", [labels]
    graph = meta.SubGraphMetadataT()
    graph.inputTensorMetadata, graph.outputTensorMetadata = [photo], [nearness]
    root = meta.ModelMetadataT()
    root.name, root.license, root.subgraphMetadata = "Depth Anything V2 Small, modified for Granea", "Apache-2.0", [graph]
    builder = flatbuffers.Builder(1024)
    builder.Finish(root.Pack(builder), b"M001")

    model = schema.ModelT.InitFromObj(schema.Model.GetRootAsModel(source.read_bytes(), 0))
    buffer, entry = schema.BufferT(), schema.MetadataT()
    buffer.data = np.frombuffer(bytes(builder.Output()), np.uint8)
    model.buffers.append(buffer)
    entry.name, entry.buffer = "TFLITE_METADATA", len(model.buffers) - 1
    model.metadata = [entry]
    builder = flatbuffers.Builder(1024)
    builder.Finish(model.Pack(builder), b"TFL3")
    target.write_bytes(builder.Output())
    with zipfile.ZipFile(target, "a") as out:
        # A fixed date keeps the output identical between runs.
        out.writestr(zipfile.ZipInfo("labels.txt", (1980, 1, 1, 0, 0, 0)), b"nearness\n")


if __name__ == "__main__":
    folder, output = sys.argv[1], Path(sys.argv[2])
    with tempfile.TemporaryDirectory() as work:
        full, small = Path(work, "full.tflite"), Path(work, "small.tflite")
        litert_torch.convert(Nearness(folder).eval(), (torch.rand(1, SIDE, SIDE, 3),)).export(str(full))
        shrink(full, small)
        describe(small, output / "depth.tflite")
