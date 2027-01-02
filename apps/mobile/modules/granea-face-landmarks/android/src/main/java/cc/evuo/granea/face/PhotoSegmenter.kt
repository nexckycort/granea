package cc.evuo.granea.face

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.framework.image.ByteBufferExtractor
import com.google.mediapipe.framework.image.MPImage
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.imagesegmenter.ImageSegmenter
import com.google.mediapipe.tasks.vision.imagesegmenter.ImageSegmenter.SegmentationOptions
import java.io.Closeable
import java.nio.ByteOrder

// The models look at 513 px or less, so a larger bitmap would only cost memory.
private const val MAX_INPUT_EDGE = 1280
internal const val MAX_MASK_EDGE = 1024

// Class order of selfie_multiclass.tflite.
private const val BACKGROUND = 0
private const val HAIR = 1

// The sky model was trained on photos this long, and its input is twice as long.
private const val SKY_TRAINED_EDGE = 257
private const val SKY_INPUT_EDGE = 513
// Below this share the first look found no sky, and the second one would mistake walls for it.
private const val SKY_SEED = 0.02f

/** What a scan looks for. `planes` turns one pixel's class confidences into the confidences it returns. */
internal enum class Scene(val model: String, val planes: List<(List<FloatArray>, Int) -> Float>) {
  PEOPLE("selfie_multiclass.tflite", listOf({ classes, i -> 1 - classes[BACKGROUND][i] }, { classes, i -> classes[HAIR][i] })),
  OBJECT("subject.tflite", listOf({ classes, i -> classes[0][i] })),
  SKY("sky.tflite", listOf({ classes, i -> classes[0][i] })),
  // Its one class is not a confidence but the nearness of each place, as a share of the closest one.
  DEPTH("depth.tflite", listOf({ classes, i -> classes[0][i] }))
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
      val classes = classify(bitmap, width, height)
      if (scene == Scene.SKY) completeSky(classes[0], bitmap, width, height)
      val count = width * height
      val result = ByteArray(count * scene.planes.size)
      scene.planes.forEachIndexed { plane, confidence ->
        for (i in 0 until count) {
          result[plane * count + i] = (confidence(classes, i).coerceIn(0f, 1f) * 255 + 0.5f).toInt().toByte()
        }
      }
      return result
    } finally {
      bitmap.recycle()
    }
  }

  private fun classify(bitmap: Bitmap, width: Int, height: Int): List<FloatArray> {
    val options = SegmentationOptions.builder().setOutputWidth(width).setOutputHeight(height).build()
    val masks = segmenter.segment(BitmapImageBuilder(bitmap).build(), options).confidenceMasks().get()
    try {
      return masks.map { floats(it, width * height) }
    } finally {
      masks.forEach(MPImage::close)
    }
  }

  /**
   * At full input size the model draws good edges but leaves holes in dark or cloudy skies. At the size it
   * was trained on it fills them, so the stronger answer of both looks wins.
   */
  private fun completeSky(sky: FloatArray, bitmap: Bitmap, width: Int, height: Int) {
    if (sky.count { it > 0.5f } < sky.size * SKY_SEED) return
    val scale = SKY_TRAINED_EDGE.toFloat() / maxOf(bitmap.width, bitmap.height)
    val right = bitmap.width * scale
    val bottom = bitmap.height * scale
    val padded = Bitmap.createBitmap(SKY_INPUT_EDGE, SKY_INPUT_EDGE, Bitmap.Config.ARGB_8888)
    val second = try {
      Canvas(padded).apply {
        drawColor(Color.rgb(127, 127, 127))
        drawBitmap(bitmap, null, RectF(0f, 0f, right, bottom), Paint(Paint.FILTER_BITMAP_FLAG))
      }
      classify(padded, SKY_INPUT_EDGE, SKY_INPUT_EDGE)[0]
    } finally {
      padded.recycle()
    }
    for (y in 0 until height) for (x in 0 until width) {
      val i = y * width + x
      sky[i] = maxOf(sky[i], sample(second, (x + 0.5f) / width * right - 0.5f, (y + 0.5f) / height * bottom - 0.5f, right, bottom))
    }
  }

  /** Bilinear, and never past the photo into the padding. */
  private fun sample(mask: FloatArray, x: Float, y: Float, right: Float, bottom: Float): Float {
    val u = x.coerceIn(0f, maxOf(0f, right - 1.5f))
    val v = y.coerceIn(0f, maxOf(0f, bottom - 1.5f))
    val column = u.toInt()
    val row = v.toInt()
    val i = row * SKY_INPUT_EDGE + column
    val top = mask[i] + (mask[i + 1] - mask[i]) * (u - column)
    val under = mask[i + SKY_INPUT_EDGE] + (mask[i + SKY_INPUT_EDGE + 1] - mask[i + SKY_INPUT_EDGE]) * (u - column)
    return top + (under - top) * (v - row)
  }

  override fun close() = segmenter.close()
}

private fun floats(mask: MPImage, count: Int): FloatArray {
  require(mask.width * mask.height == count)
  val buffer = ByteBufferExtractor.extract(mask).order(ByteOrder.nativeOrder())
  buffer.rewind()
  return FloatArray(count).also { buffer.asFloatBuffer().get(it) }
}
