package cc.evuo.granea.widget

import android.appwidget.AppWidgetManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import android.os.Build
import java.io.File
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/** The part of a photo a widget shows, decoded at the size of the widget and never above [pixels]. */
internal class PhotoFrame(private val width: Int, private val height: Int, private val pixels: Long, private val radius: Float) {
  fun decode(file: File): Bitmap? {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, options)
    val (sourceWidth, sourceHeight) = options.outWidth to options.outHeight
    if (sourceWidth <= 0 || sourceHeight <= 0) return null
    // Size of the widget in pixels of the photo.
    val cover = min(sourceWidth / width.toFloat(), sourceHeight / height.toFloat())
    val budget = min(1f, sqrt(pixels / (width.toFloat() * height)))
    val scale = min(budget, cover)
    val outputWidth = max(1, (width * scale).toInt())
    val outputHeight = max(1, (height * scale).toInt())
    options.inJustDecodeBounds = false
    options.inSampleSize = Integer.highestOneBit(max(1, (cover / scale).toInt()))
    val source = BitmapFactory.decodeFile(file.path, options) ?: return null
    return try {
      crop(source, outputWidth, outputHeight, radius * scale)
    } finally {
      source.recycle()
    }
  }

  private fun crop(source: Bitmap, width: Int, height: Int, radius: Float): Bitmap {
    val scale = max(width / source.width.toFloat(), height / source.height.toFloat())
    val matrix = Matrix()
    matrix.setScale(scale, scale)
    // Heads are usually above the middle of a tall photo.
    matrix.postTranslate((width - source.width * scale) / 2, (height - source.height * scale) * TOP_SHARE)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    paint.shader = BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(matrix) }
    val output = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    Canvas(output).drawRoundRect(0f, 0f, width.toFloat(), height.toFloat(), radius, radius, paint)
    return output
  }

  companion object {
    private const val TOP_SHARE = .35f
    private const val BYTES_PER_PIXEL = 4
    /** Photos the launcher may hold at once while it turns them. */
    private const val LOADED = 3

    fun of(context: Context, widget: Int, photos: Int): PhotoFrame {
      val metrics = context.resources.displayMetrics
      val options = AppWidgetManager.getInstance(context).getAppWidgetOptions(widget)
      // In portrait a widget is as wide as its minimum and as tall as its maximum.
      val dp = { key: String -> options.getInt(key).takeIf { it > 0 } ?: DEFAULT_DP }
      val width = dp(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) * metrics.density
      val height = dp(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT) * metrics.density
      // Android rejects a widget whose bitmaps take more than 1.5 screens. From version 16 it loads every
      // photo of the list at once, and leaves out those that do not fit.
      val limit = metrics.widthPixels.toLong() * metrics.heightPixels * BYTES_PER_PIXEL * 3 / 2
      val share = if (Build.VERSION.SDK_INT >= 36) max(1, photos) else LOADED
      val pixels = limit * 4 / 5 / share / BYTES_PER_PIXEL
      // Launchers clip widgets to their own corners from Android 12.
      val radius = if (Build.VERSION.SDK_INT >= 31) 0f else context.resources.getDimension(R.dimen.granea_widget_radius)
      return PhotoFrame(max(1, width.toInt()), max(1, height.toInt()), pixels, radius)
    }

    private const val DEFAULT_DP = 180
  }
}
