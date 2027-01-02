"""Attach MediaPipe Image Segmenter metadata to a single-channel float model."""
import zipfile
from pathlib import Path

import flatbuffers
import numpy as np
from mediapipe.tasks.metadata import metadata_schema_py_generated as meta
from mediapipe.tasks.metadata import schema_py_generated as schema


def describe(source: Path, target: Path, name: str, label: str):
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
    output = meta.TensorMetadataT()
    output.name, output.associatedFiles = label, [labels]
    graph = meta.SubGraphMetadataT()
    graph.inputTensorMetadata, graph.outputTensorMetadata = [photo], [output]
    root = meta.ModelMetadataT()
    root.name, root.license, root.subgraphMetadata = name, "Apache-2.0", [graph]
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
        out.writestr(zipfile.ZipInfo("labels.txt", (1980, 1, 1, 0, 0, 0)), (label + "\n").encode())
