package cc.evuo.granea.raw

import java.io.RandomAccessFile
import kotlin.math.roundToInt

internal const val MAX_PIXELS = 64_000_000L

private const val CFA = 32803
private const val LINEAR_RAW = 34892

internal class Area(val x: Int, val y: Int, val width: Int, val height: Int)

/** The uncompressed sensor image of a DNG file and everything needed to develop it. */
internal class DngImage(file: RandomAccessFile) : SensorImage {
  private val tiff = Tiff(file)
  private val main = tiff.directories.first()
  private val image = selectImage()

  private val bits: Int
  /** One for a Bayer mosaic, three for an image that already has full color. */
  override val samples: Int
  private val width = dimension(256)
  private val height = dimension(257)
  /** The part of the sensor that received light. */
  override val active: Area
  /** The part of the active area meant to be seen. */
  override val crop: Area
  /** Color of each position of the 2x2 mosaic, or null for full color images. */
  override val mosaic: IntArray?

  private val tileWidth: Int
  private val tileHeight: Int
  private val tilesAcross: Int
  private val tileRowBytes: Int
  private val offsets: LongArray

  private val linearization: IntArray?
  private val black: FloatArray
  private val scale: FloatArray
  private val blackColumns: Int
  private val blackRows: Int
  private val blackAcross: DoubleArray?
  private val blackDown: DoubleArray?
  private val maps: List<GainMap>

  override val profile: DngProfile
  /** Color under the white balance the camera recorded. */
  override val recorded: DngColor
  override val exposure: Double
  override val orientation: Int

  private val buffer: ByteArray
  private val codes: IntArray

  init {
    if (number(259, 1) != 1) throw RawException("ERR_RAW_COMPRESSED", "Compressed DNG")
    if (width.toLong() * height > MAX_PIXELS) throw RawException("ERR_RAW_SIZE", "Too many pixels")

    val photometric = number(262, 0)
    samples = number(277, 1)
    if (samples != if (photometric == CFA) 1 else 3) unsupported("$samples samples per pixel")
    if (samples > 1 && number(284, 1) != 1) unsupported("Planar samples")
    val depths = numbers(258)
    if (depths == null || depths.isEmpty()) damaged("Missing bit depth")
    bits = depths[0].toInt()
    if (bits !in 8..16 || depths.any { it != depths[0] }) unsupported("$bits bits per sample")
    if (numbers(339)?.any { it != 1.0 } == true) unsupported("Samples are not unsigned integers")
    if (number(266, 1) != 1) unsupported("Fill order")
    mosaic = if (photometric == CFA) mosaic() else null

    val tiled = image.entries.containsKey(324)
    tileWidth = if (tiled) dimension(322) else width
    tileHeight = if (tiled) dimension(323) else (tiff.number(image, 278) ?: height.toDouble()).coerceIn(0.0, height.toDouble()).toInt()
    if (tileHeight < 1 || tileWidth > MAX_PIXELS || tileHeight > MAX_PIXELS) damaged("Invalid tile size")
    tilesAcross = (width - 1) / tileWidth + 1
    val rowBytes = (tileWidth.toLong() * samples * bits + 7) / 8
    if (rowBytes > MAX_PIXELS) damaged("Invalid tile size")
    tileRowBytes = rowBytes.toInt()
    offsets = segments(tiled)

    active = numbers(50829)?.let {
      if (it.size != 4) damaged("Invalid active area")
      Area(it[1].toInt(), it[0].toInt(), (it[3] - it[1]).toInt(), (it[2] - it[0]).toInt())
    } ?: Area(0, 0, width, height)
    if (!inside(active, width, height) || active.width < 8 || active.height < 8) damaged("Invalid active area")
    crop = crop()

    linearization = numbers(50712)?.let { table ->
      if (table.isEmpty()) damaged("Empty linearization table")
      IntArray(table.size) { table[it].toInt() }
    }
    val repeat = numbers(50713) ?: doubleArrayOf(1.0, 1.0)
    if (repeat.size != 2 || repeat.any { it < 1 || it > 64 }) damaged("Invalid black level")
    blackRows = repeat[0].toInt()
    blackColumns = repeat[1].toInt()
    val levels = numbers(50714) ?: doubleArrayOf(0.0)
    val white = numbers(50717) ?: doubleArrayOf(((1 shl bits) - 1).toDouble())
    val count = blackRows * blackColumns * samples
    if (levels.size != count && levels.size != 1 || white.size != samples && white.size != 1) damaged("Invalid levels")
    black = FloatArray(count) { levels[if (levels.size == 1) 0 else it].toFloat() }
    scale = FloatArray(count) { index ->
      val range = white[if (white.size == 1) 0 else index % samples] - black[index]
      if (!range.isFinite() || range < 1) damaged("Invalid levels")
      (1 / range).toFloat()
    }
    blackAcross = delta(50715, active.width)
    blackDown = delta(50716, active.height)

    gainMaps(tiff.raw(image, 51008), false)
    maps = gainMaps(tiff.raw(image, 51009), true)
    gainMaps(tiff.raw(image, 51022), false)

    profile = profile()
    recorded = profile.resolve()
    // Darkening on its own would turn clipped highlights gray, so only positive compensation applies.
    exposure = (shared(50730)?.firstOrNull() ?: 0.0).let { if (it.isFinite()) it.coerceIn(0.0, 5.0) else 0.0 }
    orientation = (tiff.number(main, 274) ?: 1.0).toInt().let { if (it in 1..8) it else 1 }

    buffer = ByteArray((minOf(tileWidth, width).toLong() * samples * bits + 7).toInt() / 8)
    codes = IntArray(width * samples)
  }

  private fun selectImage(): Tiff.Directory {
    // Other RAW formats are TIFF files too, but only DNG documents how to develop them.
    val version = tiff.raw(main, 50706) ?: unsupported("Not a DNG file")
    if (version.isEmpty() || version[0].toInt() != 1) unsupported("Unknown DNG version")
    return tiff.directories.filter { directory ->
      (tiff.number(directory, 254) ?: 0.0) == 0.0 &&
        tiff.number(directory, 262).let { it == CFA.toDouble() || it == LINEAR_RAW.toDouble() }
    }.maxByOrNull { (tiff.number(it, 256) ?: 0.0) * (tiff.number(it, 257) ?: 0.0) }
      ?: unsupported("No sensor image")
  }

  private fun numbers(tag: Int) = tiff.numbers(image, tag)
  private fun number(tag: Int, fallback: Int) = tiff.number(image, tag)?.toInt() ?: fallback
  /** Color tags belong to the first directory, but some writers repeat or move them. */
  private fun shared(tag: Int) = tiff.numbers(main, tag) ?: numbers(tag)

  private fun dimension(tag: Int): Int {
    val value = tiff.number(image, tag) ?: damaged("Missing size")
    if (!(value >= 1 && value <= Int.MAX_VALUE)) damaged("Invalid size")
    return value.toInt()
  }

  private fun inside(area: Area, width: Int, height: Int) =
    area.x >= 0 && area.y >= 0 && area.width > 0 && area.height > 0 &&
      area.x.toLong() + area.width <= width && area.y.toLong() + area.height <= height

  private fun mosaic(): IntArray {
    val size = numbers(33421)
    val pattern = tiff.raw(image, 33422)?.map { it.toInt() }
    val planes = tiff.raw(image, 50710)?.map { it.toInt() }
    if (size == null || size.any { it != 2.0 } || pattern?.size != 4 || number(50711, 1) != 1 ||
      planes != null && planes != listOf(0, 1, 2)) unsupported("Not a Bayer mosaic")
    val bayer = setOf(listOf(0, 1, 1, 2), listOf(2, 1, 1, 0), listOf(1, 0, 2, 1), listOf(1, 2, 0, 1))
    if (pattern !in bayer) unsupported("Not a Bayer mosaic")
    return pattern.toIntArray()
  }

  private fun crop(): Area {
    val pixel = numbers(50718)
    if (pixel != null && (pixel.size != 2 || pixel[0] != pixel[1])) unsupported("Non-square pixels")
    val origin = numbers(50719)
    val size = numbers(50720)
    if (origin == null || size == null) return Area(0, 0, active.width, active.height)
    if (origin.size != 2 || size.size != 2 || (origin + size).any { !it.isFinite() }) damaged("Invalid crop")
    val area = Area(origin[0].roundToInt(), origin[1].roundToInt(), size[0].roundToInt(), size[1].roundToInt())
    if (!inside(area, active.width, active.height)) damaged("Invalid crop")
    if (samples == 1 && minOf(area.width, area.height) < 2) unsupported("Crop smaller than a Bayer cell")
    return area
  }

  private fun delta(tag: Int, size: Int) = numbers(tag)?.also { values ->
    if (values.size != size || values.any { !it.isFinite() }) damaged("Invalid black level")
  }

  private fun segments(tiled: Boolean): LongArray {
    val starts = numbers(if (tiled) 324 else 273) ?: damaged("Missing image data")
    val counts = numbers(if (tiled) 325 else 279)
    val down = (height - 1) / tileHeight + 1
    if (starts.size.toLong() != tilesAcross.toLong() * down) damaged("Wrong number of image segments")
    if (counts != null && counts.size != starts.size) damaged("Wrong number of image segments")
    return LongArray(starts.size) { index ->
      val rows = minOf(tileHeight, height - index / tilesAcross * tileHeight)
      val needed = rows.toLong() * tileRowBytes
      val start = starts[index].toLong()
      if (start < 8 || start + needed > tiff.length || counts != null && counts[index] < needed) damaged("Truncated image data")
      start
    }
  }

  private fun profile(): DngProfile {
    fun matrix(tag: Int): DoubleArray? {
      val values = shared(tag) ?: return null
      if (values.size != 9) unsupported("Not a three color camera")
      if (values.any { !it.isFinite() }) damaged("Invalid color matrix")
      return values
    }
    /** The second matrix counts only when the first exists too. */
    fun pair(first: Int, second: Int) = matrix(first)?.let { listOfNotNull(it, matrix(second)) } ?: emptyList()
    val colors = pair(50721, 50722).ifEmpty { unsupported("No camera color profile") }
    val neutral = shared(50728) ?: unsupported("No white balance")
    val balance = shared(50727) ?: doubleArrayOf(1.0, 1.0, 1.0)
    if (neutral.size != 3 || balance.size != 3) unsupported("Not a three color camera")
    return DngProfile(
      neutral, listOf(50778, 50779).map { tag -> shared(tag)?.firstOrNull()?.let { illuminantTemperature(it.toInt()) } },
      colors, pair(50723, 50724), pair(50964, 50965), balance
    )
  }

  /** Reads one row of the active area as linear light between 0 and 1, white balanced when there are [gains]. */
  override fun readRow(y: Int, output: FloatArray, gains: FloatArray?) {
    readCodes(y + active.y)
    val table = linearization
    val levelRow = y % blackRows * blackColumns * samples
    val down = blackDown?.get(y)?.toFloat() ?: 0f
    var from = active.x * samples
    var to = 0
    for (x in 0 until active.width) {
      val level = levelRow + x % blackColumns * samples
      val offset = down + (blackAcross?.get(x)?.toFloat() ?: 0f)
      for (sample in 0 until samples) {
        var code = codes[from++]
        if (table != null) code = table[minOf(code, table.size - 1)]
        output[to++] = ((code - black[level + sample] - offset) * scale[level + sample]).coerceIn(0f, 1f)
      }
    }
    for (map in maps) map.apply(y, output, active.width, active.height, samples)
    if (gains == null) return
    // Clipping after the white balance keeps blown highlights neutral.
    if (mosaic == null) {
      for (index in 0 until to) output[index] = minOf(1f, output[index] * gains[index % 3])
    } else {
      val even = gains[mosaic[(y and 1) * 2]]
      val odd = gains[mosaic[(y and 1) * 2 + 1]]
      for (index in 0 until to) output[index] = minOf(1f, output[index] * if (index and 1 == 0) even else odd)
    }
  }

  private fun readCodes(y: Int) {
    val mask = (1 shl bits) - 1
    for (tile in 0 until tilesAcross) {
      val start = tile * tileWidth
      val count = minOf(tileWidth, width - start) * samples
      val offset = offsets[y / tileHeight * tilesAcross + tile] + (y % tileHeight).toLong() * tileRowBytes
      tiff.read(offset, buffer, (count.toLong() * bits + 7).toInt() / 8)
      val to = start * samples
      when (bits) {
        8 -> for (index in 0 until count) codes[to + index] = buffer[index].toInt() and 255
        16 -> {
          val high = if (tiff.littleEndian) 1 else 0
          for (index in 0 until count) {
            codes[to + index] =
              ((buffer[index * 2 + high].toInt() and 255) shl 8) or (buffer[index * 2 + 1 - high].toInt() and 255)
          }
        }
        else -> {
          // Other depths are packed from the highest bit down, whatever the byte order of the file.
          var pending = 0
          var available = 0
          var next = 0
          for (index in 0 until count) {
            while (available < bits) {
              pending = (pending shl 8) or (buffer[next++].toInt() and 255)
              available += 8
            }
            available -= bits
            codes[to + index] = (pending ushr available) and mask
          }
        }
      }
    }
  }
}
