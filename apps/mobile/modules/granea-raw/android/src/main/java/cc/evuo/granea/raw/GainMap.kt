package cc.evuo.granea.raw

import java.nio.ByteBuffer

private const val OPTIONAL = 1
private const val GAIN_MAP = 9
/** Lens distortion, radial vignetting and dead pixel corrections. The photo is usable without them. */
private val cosmetic = setOf(1, 2, 3, 4, 5)

/** Lens shading correction. Phones store one map per Bayer position. */
internal class GainMap(
  private val top: Int, private val left: Int, private val bottom: Int, private val right: Int,
  private val plane: Int, private val planes: Int, private val rowPitch: Int, private val columnPitch: Int,
  private val rows: Int, private val columns: Int,
  private val rowSpacing: Double, private val columnSpacing: Double,
  private val rowOrigin: Double, private val columnOrigin: Double,
  private val mapPlanes: Int, private val gains: FloatArray
) {
  private val line = FloatArray(columns * mapPlanes)

  /** Multiplies one row of the active area. Values stay clipped at the sensor's white level. */
  fun apply(y: Int, values: FloatArray, width: Int, height: Int, samples: Int) {
    if (y < top || y >= bottom || (y - top) % rowPitch != 0) return
    val row = (((y + 0.5) / height - rowOrigin) / rowSpacing).coerceIn(0.0, rows - 1.0)
    val above = row.toInt()
    val below = minOf(above + 1, rows - 1)
    val blend = (row - above).toFloat()
    for (index in line.indices) {
      val start = gains[above * line.size + index]
      line[index] = start + (gains[below * line.size + index] - start) * blend
    }
    val scale = (1 / (width * columnSpacing)).toFloat()
    val origin = ((0.5 / width - columnOrigin) / columnSpacing).toFloat()
    val limit = columns - 1f
    for (x in left until minOf(right, width) step columnPitch) {
      val column = (x * scale + origin).coerceIn(0f, limit)
      val before = column.toInt()
      val after = minOf(before + 1, columns - 1)
      for (sample in plane until minOf(plane + planes, samples)) {
        val mapPlane = minOf(sample - plane, mapPlanes - 1)
        val start = line[before * mapPlanes + mapPlane]
        val gain = start + (line[after * mapPlanes + mapPlane] - start) * (column - before)
        val index = x * samples + sample
        values[index] = minOf(1f, values[index] * gain)
      }
    }
  }
}

/**
 * Reads the correction list of one development stage. Fails on required corrections this decoder does
 * not know, because the result would be wrong. Opcode lists are big-endian in every file.
 */
internal fun gainMaps(data: ByteArray?, afterLinearization: Boolean): List<GainMap> {
  if (data == null) return emptyList()
  val buffer = ByteBuffer.wrap(data)
  if (buffer.remaining() < 4) damaged("Truncated correction list")
  val maps = mutableListOf<GainMap>()
  repeat(buffer.int) {
    if (buffer.remaining() < 16) damaged("Truncated correction list")
    val id = buffer.int
    buffer.int
    val flags = buffer.int
    val size = buffer.int
    if (size < 0 || size > buffer.remaining()) damaged("Truncated correction")
    val end = buffer.position() + size
    if (id == GAIN_MAP && afterLinearization) maps += gainMap(buffer, size)
    else if (flags and OPTIONAL == 0 && id !in cosmetic) unsupported("Required correction $id")
    buffer.position(end)
  }
  return maps
}

private fun gainMap(buffer: ByteBuffer, size: Int): GainMap {
  if (size < 76) damaged("Truncated gain map")
  val area = IntArray(10) { buffer.int }
  val placement = DoubleArray(4) { buffer.double }
  val mapPlanes = buffer.int
  val (top, left, bottom, right) = area
  val rows = area[8]
  val columns = area[9]
  val valid = top >= 0 && left >= 0 && bottom >= top && right >= left && area[4] >= 0 &&
    area[5] in 1..4 && area[6] > 0 && area[7] > 0 && rows > 0 && columns > 0 && mapPlanes in 1..4 &&
    rows.toLong() * columns * mapPlanes == (size - 76) / 4L && placement.all { it.isFinite() } &&
    (rows == 1 || placement[0] > 0) && (columns == 1 || placement[1] > 0)
  if (!valid) damaged("Invalid gain map")
  val gains = FloatArray(rows * columns * mapPlanes) { buffer.float }
  if (gains.any { !it.isFinite() || it < 0 }) damaged("Invalid gain map")
  return GainMap(
    top, left, bottom, right, area[4], area[5], area[6], area[7], rows, columns,
    if (rows == 1) 1.0 else placement[0], if (columns == 1) 1.0 else placement[1],
    placement[2], placement[3], mapPlanes, gains
  )
}
