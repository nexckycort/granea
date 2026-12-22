# Segmentation models

Both models run on the device through the MediaPipe Tasks library that already ships for face landmarks. Nothing is downloaded at runtime.

| Asset | Finds | Original | License |
| --- | --- | --- | --- |
| `selfie_multiclass.tflite` (8.3 MB) | Person and hair | [MediaPipe Selfie Multiclass 256x256](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite), Google, [model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Multiclass%20Segmentation.pdf) | Apache 2.0, stated in the model card |
| `sky.tflite` (2.4 MB) | Sky | [DeepLab v3 MobileNet v2, ADE20K](https://www.kaggle.com/models/spsayakpaul/deeplabv3-mobilenetv2/tfLite/ade20k/2), a TFLite build of `deeplabv3_mnv2_ade20k_train_2018_12_03` from Google's [DeepLab model zoo](https://github.com/tensorflow/models/blob/master/research/deeplab/g3doc/model_zoo.md) | Apache 2.0, as listed on Kaggle and for the repository that publishes the checkpoint |

The [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) asks for changes to be stated. `prepare_models.py` makes them:

- `selfie_multiclass.tflite` stores its weights as 16-bit floats. An 8-bit version is 4 MB smaller, but it leaves holes and specks in hair.
- `sky.tflite` drops the final upscaling of 151 classes to 513 px, about 160 MB of floats, and returns the probability of sky at 129 px.

SHA-256 of the originals:

```
c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0  selfie_multiclass_256x256.tflite
0acdf37d5db38e681646ce79557c2af516650ecca5377b15c9cb171f751556cb  deeplab_ade20k.tflite (2.tflite inside the Kaggle archive)
```

iOS uses Vision's person segmentation instead and has no hair or sky model.
