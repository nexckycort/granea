package cc.evuo.granea.raw

import kotlin.math.pow
import kotlin.math.roundToInt

/** Linear light to 8-bit sRGB. Sixteen bits of input keep dark tones from banding. */
private val srgb = ByteArray(65536) { index ->
  val value = index / 65535.0
  val encoded = if (value <= 0.0031308) value * 12.92 else 1.055 * value.pow(1 / 2.4) - 0.055
  (encoded * 255).roundToInt().toByte()
}

/** The user's settings resolved for one photo. [stops] is on top of the exposure the camera asks for. */
internal class Recipe(val color: DngColor, exposure: Double, stops: Double) {
  private val gain = 2.0.pow(exposure + stops).toFloat() * 65535f
  private val m = FloatArray(9) { color.toSrgb[it] * gain }

  private fun encode(value: Float) = srgb[value.coerceIn(0f, 65535f).toInt()].toInt() and 255

  /** Turns white balanced linear camera colors into opaque ARGB. */
  fun print(rgb: FloatArray, pixels: IntArray) {
    for (x in pixels.indices) {
      val r = rgb[x * 3]
      val g = rgb[x * 3 + 1]
      val b = rgb[x * 3 + 2]
      pixels[x] = (255 shl 24) or
        (encode(m[0] * r + m[1] * g + m[2] * b) shl 16) or
        (encode(m[3] * r + m[4] * g + m[5] * b) shl 8) or
        encode(m[6] * r + m[7] * g + m[8] * b)
    }
  }
}

internal fun SensorImage.recipe(stops: Double, balance: Balance?) =
  Recipe(if (balance == null) recorded else profile.resolve(balance), exposure, stops)

/**
 * Develops the visible area one row at a time and hands each to [write] as opaque ARGB. At most five
 * sensor rows are in memory. The array passed to [write] is reused.
 */
internal fun SensorImage.develop(recipe: Recipe, write: (Int, IntArray) -> Unit) {
  val gains = recipe.color.gains
  val rgb = FloatArray(crop.width * 3)
  val pixels = IntArray(crop.width)
  val rows = if (mosaic == null) null else MosaicRows(this, gains)
  val full = if (rows == null) FloatArray(active.width * 3) else null
  for (y in 0 until crop.height) {
    if (rows != null) rows.demosaic(y + crop.y, crop.x, crop.width, rgb)
    else if (full != null) {
      readRow(y + crop.y, full, gains)
      full.copyInto(rgb, 0, crop.x * 3, (crop.x + crop.width) * 3)
    }
    recipe.print(rgb, pixels)
    write(y, pixels)
  }
}

/** A sliding window of sensor rows, mirrored at the edges so the mosaic keeps its phase. */
private class MosaicRows(private val image: SensorImage, private val gains: FloatArray) {
  private val width = image.active.width
  private val height = image.active.height
  private val mosaic = requireNotNull(image.mosaic)
  private val input = FloatArray(width)
  private val window = Array(5) { FloatArray(width + 4) }
  private val loaded = IntArray(5) { -1 }

  private fun row(y: Int): FloatArray {
    val source = if (y < 0) -y else if (y >= height) 2 * height - 2 - y else y
    val slot = source % 5
    val line = window[slot]
    if (loaded[slot] != source) {
      image.readRow(source, input, gains)
      input.copyInto(line, 2)
      line[0] = input[2]
      line[1] = input[1]
      line[width + 2] = input[width - 2]
      line[width + 3] = input[width - 3]
      loaded[slot] = source
    }
    return line
  }

  /** Malvar, He and Cutler's gradient-corrected linear interpolation. */
  fun demosaic(y: Int, left: Int, count: Int, output: FloatArray) {
    val a = row(y - 2)
    val b = row(y - 1)
    val c = row(y)
    val d = row(y + 1)
    val e = row(y + 2)
    val phase = (y and 1) * 2
    // The color other than green that this row measures.
    val own = if (mosaic[phase] == 1) mosaic[phase + 1] else mosaic[phase]
    var to = 0
    for (column in left until left + count) {
      val x = column + 2
      val center = c[x]
      val across = c[x - 1] + c[x + 1]
      val down = b[x] + d[x]
      val farAcross = c[x - 2] + c[x + 2]
      val farDown = a[x] + e[x]
      val corners = b[x - 1] + b[x + 1] + d[x - 1] + d[x + 1]
      if (mosaic[phase + (column and 1)] == 1) {
        output[to + 1] = center
        output[to + own] = limit((5 * center + 4 * across - corners - farAcross + farDown / 2) / 8)
        output[to + 2 - own] = limit((5 * center + 4 * down - corners - farDown + farAcross / 2) / 8)
      } else {
        output[to + own] = center
        output[to + 1] = limit((4 * center + 2 * (across + down) - farAcross - farDown) / 8)
        output[to + 2 - own] = limit((6 * center + 2 * corners - 1.5f * (farAcross + farDown)) / 8)
      }
      to += 3
    }
  }

  private fun limit(value: Float) = value.coerceIn(0f, 1f)
}

/** Where a developed row lands once the photo is upright. */
internal class Orientation(private val value: Int, private val width: Int, private val height: Int) {
  val swapped = value >= 5
  /** Whether pixels of a developed row run from the last output column or row to the first. */
  val reversed = value == 2 || value == 3 || value == 7 || value == 8
  val outputWidth = if (swapped) height else width
  val outputHeight = if (swapped) width else height

  /** Output row, or output column when [swapped]. */
  fun line(y: Int) = if (value == 3 || value == 4 || value == 6 || value == 7) height - 1 - y else y
}
