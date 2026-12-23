package cc.evuo.granea.encoder

import java.nio.ByteBuffer

/** A plane of a 4:2:0 image. Encoders choose their own strides. */
internal class Plane(val buffer: ByteBuffer, val rowStride: Int, val pixelStride: Int)

/** Converts one square of the photo at a time to full range BT.601, the matrix JPEG uses too. */
internal class YuvTile(private val width: Int, private val height: Int) {
  private val rows = arrayOf(ByteArray(width * 4), ByteArray(width * 4))
  private val luma = ByteArray(width)

  init {
    require(width % 2 == 0 && height % 2 == 0)
  }

  fun fill(pixels: Pixels, left: Int, top: Int, y: Plane, u: Plane, v: Plane) {
    for (line in 0 until height step 2) {
      for ((offset, row) in rows.withIndex()) {
        pixels.read(row, left, top + line + offset)
        writeLuma(row, y, line + offset)
      }
      writeChroma(u, v, line / 2)
    }
  }

  private fun writeLuma(row: ByteArray, plane: Plane, line: Int) {
    for (x in 0 until width) {
      val red = row[x * 4].toInt() and 255
      val green = row[x * 4 + 1].toInt() and 255
      val blue = row[x * 4 + 2].toInt() and 255
      luma[x] = ((19595 * red + 38470 * green + 7471 * blue + 32768) shr 16).toByte()
    }
    val start = line * plane.rowStride
    if (plane.pixelStride == 1) {
      plane.buffer.position(start)
      plane.buffer.put(luma)
    } else {
      for (x in 0 until width) plane.buffer.put(start + x * plane.pixelStride, luma[x])
    }
  }

  /** Each chroma sample averages four pixels. */
  private fun writeChroma(u: Plane, v: Plane, line: Int) {
    for (x in 0 until width / 2) {
      var red = 0
      var green = 0
      var blue = 0
      for (row in rows) {
        for (index in x * 8..x * 8 + 4 step 4) {
          red += row[index].toInt() and 255
          green += row[index + 1].toInt() and 255
          blue += row[index + 2].toInt() and 255
        }
      }
      // The sums hold four pixels, so the 16-bit coefficients need two more bits.
      val cb = ((-11059 * red - 21709 * green + 32768 * blue + ROUND) shr 18) + 128
      val cr = ((32768 * red - 27439 * green - 5329 * blue + ROUND) shr 18) + 128
      u.buffer.put(line * u.rowStride + x * u.pixelStride, cb.coerceIn(0, 255).toByte())
      v.buffer.put(line * v.rowStride + x * v.pixelStride, cr.coerceIn(0, 255).toByte())
    }
  }

  private companion object {
    const val ROUND = 1 shl 17
  }
}
