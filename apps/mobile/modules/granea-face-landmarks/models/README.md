# Segmentation and depth models

Android runs these models through the MediaPipe Tasks library that already ships for face landmarks. iOS runs U²-NetP with Core ML. Nothing is downloaded at runtime.

| Asset | Finds | Original | License |
| --- | --- | --- | --- |
| `selfie_multiclass.tflite` (8.3 MB) | Person and hair | [MediaPipe Selfie Multiclass 256x256](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite), Google, [model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Multiclass%20Segmentation.pdf) | Apache 2.0, stated in the model card |
| `subject.tflite` or `GraneaSubject.mlmodel` (4.6 MB each, one per platform) | Salient objects | [U²-NetP](https://github.com/xuebinqin/U-2-Net) by Qin et al., [ONNX from rembg](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx) | Apache 2.0, see the bundled notices |
| `sky.tflite` (2.4 MB) | Sky | [DeepLab v3 MobileNet v2, ADE20K](https://www.kaggle.com/models/spsayakpaul/deeplabv3-mobilenetv2/tfLite/ade20k/2), a TFLite build of `deeplabv3_mnv2_ade20k_train_2018_12_03` from Google's [DeepLab model zoo](https://github.com/tensorflow/models/blob/master/research/deeplab/g3doc/model_zoo.md) | Apache 2.0, as listed on Kaggle and for the repository that publishes the checkpoint |
| `depth.tflite` (16.9 MB) | Nearness of every place, for the lens blur | [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf) at revision `5426e4f`, from the authors' [repository](https://github.com/DepthAnything/Depth-Anything-V2) | Apache 2.0 for the code and for the weights of the Small model, stated in the model card and in the LICENSE section of the repository. The Base, Large and Giant models are CC BY-NC 4.0 and must not be used |

The [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) asks for changes to be stated. `prepare_models.py`, `prepare_subject.py` and `prepare_depth.py` make them:

- `selfie_multiclass.tflite` stores its weights as 16-bit floats. An 8-bit version is 4 MB smaller, but it leaves holes and specks in hair.
- `sky.tflite` drops the final upscaling of 151 classes to 513 px, about 160 MB of floats, and returns the probability of sky at 129 px.
- `depth.tflite` is converted from the published safetensors with a fixed input of 392 px and its own color normalization. The output is divided by its largest value, so 1 is the closest place and 0 the farthest. Matrices store 4-bit weights in blocks of 32 values and convolutions store 8-bit weights. Against the full 99 MB model the result differs by 0.8 to 2.8 % on average over the sample photos. One 4-bit scale per matrix row would save another 0.9 MB, but it is off by 3 to 11 %. An 8-bit version differs by less than 1 % and takes 26.7 MB.

MiDaS v2.1 Small is also free to ship (MIT). It is a fallback candidate if this model turns out too slow on phones: its quality was not compared here.

SHA-256 of the originals:

```
c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0  selfie_multiclass_256x256.tflite
0acdf37d5db38e681646ce79557c2af516650ecca5377b15c9cb171f751556cb  deeplab_ade20k.tflite (2.tflite inside the Kaggle archive)
3152477ce0d8d6978d76b995120de97cb5b928701fd0f817769f59e249a16b70  model.safetensors (Depth Anything V2 Small)
```

SHA-256 of `depth.tflite`, which two runs of the script reproduced:

```
b21f885ce2d7c5b40bb34440237fcd4b38798bc97b432879c490e84ebc285dde  depth.tflite
```

iOS uses Vision's person segmentation instead and has no hair, sky or depth model. There the lens blur reads the depth that Portrait photos carry, or else separates people from the background with Vision.

## U²-NetP

Cutout and local Subject/Background masks try the person detector first. If it cannot find a person, U²-NetP estimates the most salient region. Cutout also offers Main object when it finds people. The model sees the whole picture and may still favor a person, merge objects, miss thin lines or pick a mountain ridge. It does not label individual instances. Points and brush strokes remain editable. Old builds or weak results fall back to the existing color analysis.

Both conversions use the same ONNX weights as Inkform. The original declares 320 × 320. We specialize the resizing steps for 192 × 192, include peak and channel normalization, and keep only the first sigmoid map. Inputs are RGB in [0,1]. Native code resamples the map to the requested mask size. The shared filter checks the raw peak and range before normalizing, then rejects tiny, nearly full or weak masks. Each platform ships only its own model. The graph runs on demand and the cutout workspace caches the small mask across corrections.

Rebuild from this directory using the linked ONNX file as the first path. The two converters use different PyTorch versions. The scripts check the source digest before reading weights.

```sh
uv run --python 3.12 --index-strategy unsafe-best-match --extra-index-url https://download.pytorch.org/whl/cpu \
  --with torch==2.16.0+cpu --with onnx==1.24.0 --with litert-torch==0.12.0 --with mediapipe==1.5.0 \
  prepare_subject.py android u2netp.onnx ../android/src/main/assets
uv run --python 3.12 --index-strategy unsafe-best-match --extra-index-url https://download.pytorch.org/whl/cpu \
  --with torch==2.7.0+cpu --with onnx==1.24.0 --with coremltools==9.0 --with 'numpy<2.4' \
  prepare_subject.py ios u2netp.onnx ../ios
```

SHA-256 of the input and shipped graphs

```
309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8  u2netp.onnx
00bc0efc72200b6742628acbdd2313b6a9527b305c5972d67427266fd2c1c758  subject.tflite
2d67c2536ef76398deaba84913c85715d4924e724df3a5ea55f1bccdca8ab872  GraneaSubject.mlmodel
```

On the 11 bundled JPEGs the TFLite output differed from the ONNX first map by less than 0.000004 mean absolute error per image with identical 192 px bilinear input. Native decoding and resampling can change the selection. The Apple runner compiles the Core ML model and checks the building in the city sample. The Android release check runs the object model on the portrait even though normal editing would use the person detector.

## Offline object selection

Use a fresh release build with networking disabled before launch and the bundled Ciudad and Retrato samples. Older native builds lack the object detector. The local ONNX comparison and Bun tests cover the Android graph, fallback, cancellation, shared inference and corrections. The Apple runner checks the graph on macOS. Physical iOS and low- and mid-range Android timings, memory peaks and visual inspection remain unverified.

1. Open Ciudad in Laboratorio → Recorte y fondos. Sujeto should select the building locally. Switch to Fondo and check the complementary region. Correct a point in Refinar and undo it. Check transparent PNG edges and the unchanged original.
2. Open Retrato. Expect Personas first. Switch to Objeto principal, add a stroke, switch back to Personas, then return to the object. Only the object should have the stroke. Check that Cabello on Android and Cielo still work independently.
3. In Efectos → Máscaras on Ciudad, cancel a subject search and check for a late mask. Repeat, add Fondo, brush a correction and compare preview with export after rotation and crop. Reopen the edit offline.
4. On a plain wall or open water check that weak detections fall back to color or manual selection. Measure first and repeated scans, rapid tool changes and a full-size export. Inspect hair, products, pets, groups and low-contrast edges separately.

Android API 37 x86_64 release check, 2027-01-01. The emulator's previous catalog, backup and 39 image files were all zero bytes. They were archived outside the active folders before testing with the rebuilt sample library. No recovery behavior changed in the app. With airplane mode on and Wi-Fi off, `scripts/e2e/android-cutout.mjs` passed for Ciudad and Retrato, including the object override, hair, sky and a saved copy. The copy survived relaunch. On Ciudad the local subject mask missed a vertical strip of the facade. Tested a brush correction and added the background. Both masks reopened after relaunch. This run did not verify transparent gallery export or physical device performance.
