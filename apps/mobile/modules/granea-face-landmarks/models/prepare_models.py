"""Rebuilds the segmentation models in ../android/src/main/assets from Google's originals. See README.md.

  uv run --python 3.12 --with mediapipe==1.5.0 --with ai-edge-quantizer==0.10.1 \
    prepare_models.py selfie_multiclass_256x256.tflite deeplab_ade20k.tflite <output directory>
"""
import sys
import zipfile
from pathlib import Path

import flatbuffers
import numpy as np
from ai_edge_quantizer import qtyping, quantizer
from mediapipe.tasks.metadata import schema_py_generated as schema

SKY = 3  # ADE20K: 0 is unlabeled, 1 wall, 2 building, 3 sky.


def halve_weights(source: Path, target: Path):
    """Stores weights as 16-bit floats. The graph still computes in 32 bits."""
    q = quantizer.Quantizer(str(source))
    q.update_quantization_recipe(
        regex=".*",
        operation_name=qtyping.TFLOperationName.ALL_SUPPORTED,
        op_config=qtyping.OpQuantizationConfig(
            weight_tensor_config=qtyping.TensorQuantizationConfig(num_bits=16, dtype=qtyping.TensorDataType.FLOAT),
            compute_precision=qtyping.ComputePrecision.FLOAT,
        ),
        algorithm_key="float_casting",
    )
    q.quantize().export_model(str(target), overwrite=True)
    # The quantizer drops the label file that TFLite metadata refers to.
    with zipfile.ZipFile(source) as labels, zipfile.ZipFile(target, "a") as out:
        for name in labels.namelist():
            add(out, name, labels.read(name))


def add(archive: zipfile.ZipFile, name: str, data: bytes):
    # A fixed date keeps the output identical between runs.
    archive.writestr(zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0)), data)


def keep_sky(source: Path, target: Path):
    """Replaces the final upscaling of 151 classes (160 MB of floats) with softmax and the sky channel."""
    model = schema.ModelT.InitFromObj(schema.Model.GetRootAsModel(source.read_bytes(), 0))
    graph = model.subgraphs[0]
    logits = graph.operators[-2].inputs[0]
    side, classes = graph.tensors[logits].shape[1], graph.tensors[logits].shape[3]
    assert (side, classes) == (129, 151)
    graph.operators = graph.operators[:-2]

    def tensor(name, shape, kind, data=None):
        buffer = 0
        if data is not None:
            item = schema.BufferT()
            item.data = np.frombuffer(np.array(data, np.int32).tobytes(), np.uint8)
            model.buffers.append(item)
            buffer = len(model.buffers) - 1
        t = schema.TensorT()
        t.name, t.shape, t.type, t.buffer = name, shape, kind, buffer
        graph.tensors.append(t)
        return len(graph.tensors) - 1

    def operator(code, options_type, options, inputs, outputs):
        c = schema.OperatorCodeT()
        c.builtinCode = c.deprecatedBuiltinCode = code
        c.version = 1
        model.operatorCodes.append(c)
        op = schema.OperatorT()
        op.opcodeIndex = len(model.operatorCodes) - 1
        op.inputs, op.outputs = inputs, outputs
        op.builtinOptionsType, op.builtinOptions = options_type, options
        graph.operators.append(op)

    floats, ints = schema.TensorType.FLOAT32, schema.TensorType.INT32
    softmax = schema.SoftmaxOptionsT()
    softmax.beta = 1.0
    chances = tensor("probabilities", [1, side, side, classes], floats)
    operator(schema.BuiltinOperator.SOFTMAX, schema.BuiltinOptions.SoftmaxOptions, softmax, [logits], [chances])
    begin, size = tensor("sky_begin", [4], ints, [0, 0, 0, SKY]), tensor("sky_size", [4], ints, [1, side, side, 1])
    sky = tensor("sky", [1, side, side, 1], floats)
    operator(schema.BuiltinOperator.SLICE, schema.BuiltinOptions.SliceOptions, schema.SliceOptionsT(), [chances, begin, size], [sky])
    graph.outputs = [sky]
    model.signatureDefs = None

    builder = flatbuffers.Builder(1024)
    builder.Finish(model.Pack(builder), b"TFL3")
    target.write_bytes(builder.Output())
    with zipfile.ZipFile(target, "a") as out:
        add(out, "labels.txt", b"sky\n")


if __name__ == "__main__":
    people, scenes, output = map(Path, sys.argv[1:])
    halve_weights(people, output / "selfie_multiclass.tflite")
    keep_sky(scenes, output / "sky.tflite")
