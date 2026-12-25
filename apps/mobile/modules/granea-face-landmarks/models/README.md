# Segmentation and depth models

The models run on the device through the MediaPipe Tasks library that already ships for face landmarks. Nothing is downloaded at runtime.

| Asset | Finds | Original | License |
| --- | --- | --- | --- |
| `selfie_multiclass.tflite` (8.3 MB) | Person and hair | [MediaPipe Selfie Multiclass 256x256](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite), Google, [model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Multiclass%20Segmentation.pdf) | Apache 2.0, stated in the model card |
| `sky.tflite` (2.4 MB) | Sky | [DeepLab v3 MobileNet v2, ADE20K](https://www.kaggle.com/models/spsayakpaul/deeplabv3-mobilenetv2/tfLite/ade20k/2), a TFLite build of `deeplabv3_mnv2_ade20k_train_2018_12_03` from Google's [DeepLab model zoo](https://github.com/tensorflow/models/blob/master/research/deeplab/g3doc/model_zoo.md) | Apache 2.0, as listed on Kaggle and for the repository that publishes the checkpoint |
| `depth.tflite` (16.9 MB) | Nearness of every place, for the lens blur | [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf) at revision `5426e4f`, from the authors' [repository](https://github.com/DepthAnything/Depth-Anything-V2) | Apache 2.0 for the code and for the weights of the Small model, stated in the model card and in the LICENSE section of the repository. The Base, Large and Giant models are CC BY-NC 4.0 and must not be used |

The [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) asks for changes to be stated. `prepare_models.py` and `prepare_depth.py` make them:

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
