package cc.evuo.granea.encoder

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorSpace
import android.graphics.Gainmap
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.media.ExifInterface
import android.os.Build
import androidx.annotation.RequiresApi
import java.io.File

/** Decoding a gain map also decodes its photo, so larger photos are read at half size or less. */
private const val MAX_DECODED = 16_000_000L

/** Reads the gain map of an Ultra HDR photo and attaches it to an edited copy. */
@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
internal object HdrJpeg {
  /** Writes the gain map upright as an opaque PNG and returns its values, or null when the photo has none. */
  fun extract(photo: File, output: File): Gainmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(photo.path, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0 || !hasGainMap(photo)) return null
    val pixels = bounds.outWidth.toLong() * bounds.outHeight
    var sample = 1
    while (pixels / sample / sample > MAX_DECODED) sample *= 2
    val decoded = BitmapFactory.decodeFile(photo.path, BitmapFactory.Options().apply { inSampleSize = sample })
      ?: return null
    try {
      val gainMap = decoded.gainmap?.takeIf(::describesBase) ?: return null
      val upright = upright(gainMap.gainmapContents, orientation(photo))
      output.outputStream().use { check(upright.compress(Bitmap.CompressFormat.PNG, 100, it)) }
      upright.recycle()
      return gainMap
    } finally {
      decoded.recycle()
    }
  }

  /** Returns false, leaving no file, when the result would not be HDR. */
  fun write(pixels: Pixels, output: File, quality: Int, values: Gainmap, contents: File): Boolean {
    val map = BitmapFactory.decodeFile(contents.path) ?: return false
    var bitmap: Bitmap? = null
    var kept = false
    try {
      bitmap = Bitmap.createBitmap(pixels.width, pixels.height, Bitmap.Config.ARGB_8888)
      bitmap.setHasAlpha(false)
      bitmap.copyPixelsFromBuffer(pixels.all())
      bitmap.gainmap = copy(values, map)
      output.outputStream().use { check(bitmap.compress(Bitmap.CompressFormat.JPEG, quality, it)) }
      kept = hasGainMap(output)
    } finally {
      if (!kept) output.delete()
      bitmap?.recycle()
      map.recycle()
    }
    return kept
  }

  private fun hasGainMap(file: File): Boolean {
    val probe = BitmapFactory.decodeFile(file.path, BitmapFactory.Options().apply { inSampleSize = 16 })
    return try { probe?.hasGainmap() == true } finally { probe?.recycle() }
  }

  /** A map from HDR to SDR needs an HDR base, which the 8-bit export is not. */
  private fun describesBase(gainMap: Gainmap) =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.BAKLAVA ||
      gainMap.gainmapDirection == Gainmap.GAINMAP_DIRECTION_SDR_TO_HDR

  private fun copy(values: Gainmap, contents: Bitmap) = Gainmap(contents).apply {
    values.ratioMin.let { setRatioMin(it[0], it[1], it[2]) }
    values.ratioMax.let { setRatioMax(it[0], it[1], it[2]) }
    values.gamma.let { setGamma(it[0], it[1], it[2]) }
    values.epsilonSdr.let { setEpsilonSdr(it[0], it[1], it[2]) }
    values.epsilonHdr.let { setEpsilonHdr(it[0], it[1], it[2]) }
    displayRatioForFullHdr = values.displayRatioForFullHdr
    minDisplayRatioForHdrTransition = values.minDisplayRatioForHdrTransition
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.BAKLAVA) {
      alternativeImagePrimaries = values.alternativeImagePrimaries
    }
  }

  /** The renderer reads the photo upright, while BitmapFactory ignores the EXIF orientation. */
  private fun orientation(photo: File) = Matrix().apply {
    when (ExifInterface(photo).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> postScale(-1f, 1f)
      ExifInterface.ORIENTATION_ROTATE_180 -> postRotate(180f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> postScale(1f, -1f)
      ExifInterface.ORIENTATION_TRANSPOSE -> { postRotate(90f); postScale(-1f, 1f) }
      ExifInterface.ORIENTATION_ROTATE_90 -> postRotate(90f)
      ExifInterface.ORIENTATION_TRANSVERSE -> { postRotate(270f); postScale(-1f, 1f) }
      ExifInterface.ORIENTATION_ROTATE_270 -> postRotate(270f)
    }
  }

  private fun upright(contents: Bitmap, orientation: Matrix): Bitmap {
    // Gains are plain numbers. Labelling them as sRGB keeps the canvas from converting them.
    if (contents.config != Bitmap.Config.ALPHA_8) contents.setColorSpace(ColorSpace.get(ColorSpace.Named.SRGB))
    val area = RectF(0f, 0f, contents.width.toFloat(), contents.height.toFloat())
    orientation.mapRect(area)
    orientation.postTranslate(-area.left, -area.top)
    val result = Bitmap.createBitmap(Math.round(area.width()), Math.round(area.height()), Bitmap.Config.ARGB_8888)
    // Single-channel maps keep their gains in the alpha channel, which white over black turns into gray.
    Canvas(result).run {
      drawColor(Color.BLACK)
      drawBitmap(contents, orientation, Paint().apply { color = Color.WHITE; isFilterBitmap = false })
    }
    result.setHasAlpha(false)
    return result
  }
}
