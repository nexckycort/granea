package cc.evuo.granea.face

import android.content.Context
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.framework.image.ByteBufferExtractor
import com.google.mediapipe.framework.image.MPImage
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.imagesegmenter.ImageSegmenter
import com.google.mediapipe.tasks.vision.imagesegmenter.ImageSegmenter.SegmentationOptions
import java.io.Closeable
import java.nio.ByteOrder

// Both models look at 513 px or less, so a larger bitmap would only cost memory.
private const val MAX_INPUT_EDGE = 1280
internal const val MAX_MASK_EDGE = 1024

// Class order of selfie_multiclass.tflite.
private const val BACKGROUND = 0
private const val HAIR = 1

/** What a scan looks for. `planes` turns one pixel's class confidences into the confidences it returns. */
internal enum class Scene(val model: String, val planes: List<(List<FloatArray>, Int) -> Float>) {
  PEOPLE("selfie_multiclass.tflite", listOf({ classes, i -> 1 - classes[BACKGROUND][i] }, { classes, i -> classes[HAIR][i] })),
  SKY("sky.tflite", listOf({ classes, i -> classes[0][i] }))
}

/** Runs MediaPipe Image Segmenter on the CPU with a model bundled in the app's assets. See models/README.md. */
internal class PhotoSegmenter(context: Context, private val scene: Scene) : Closeable {
  private val segmenter = ImageSegmenter.createFromOptions(
    context,
    ImageSegmenter.ImageSegmenterOptions.builder()
      .setBaseOptions(BaseOptions.builder().setModelAssetBuffer(readModel(context, scene.model)).build())
      .setRunningMode(RunningMode.IMAGE)
      .setOutputConfidenceMasks(true)
      .setOutputCategoryMask(false)
      .build()
  )

  /** One plane of `width * height` bytes per result, one after another. 255 is full confidence. */
  fun segment(path: String, width: Int, height: Int): ByteArray {
    require(width in 1..MAX_MASK_EDGE && height in 1..MAX_MASK_EDGE)
    val bitmap = decodeBounded(path, MAX_INPUT_EDGE)
    try {
      val options = SegmentationOptions.builder().setOutputWidth(width).setOutputHeight(height).build()
      val masks = segmenter.segment(BitmapImageBuilder(bitmap).build(), options).confidenceMasks().get()
      try {
        val count = width * height
        val classes = masks.map { floats(it, count) }
        val result = ByteArray(count * scene.planes.size)
        scene.planes.forEachIndexed { plane, confidence ->
          for (i in 0 until count) {
            result[plane * count + i] = (confidence(classes, i).coerceIn(0f, 1f) * 255 + 0.5f).toInt().toByte()
          }
        }
        return result
      } finally {
        masks.forEach(MPImage::close)
      }
    } finally {
      bitmap.recycle()
    }
  }

  override fun close() = segmenter.close()
}

private fun floats(mask: MPImage, count: Int): FloatArray {
  require(mask.width * mask.height == count)
  val buffer = ByteBufferExtractor.extract(mask).order(ByteOrder.nativeOrder())
  buffer.rewind()
  return FloatArray(count).also { buffer.asFloatBuffer().get(it) }
}
