package cc.evuo.granea.encoder

import java.nio.ByteBuffer
import kotlin.math.abs
import kotlin.math.roundToInt

// Plain JVM checks for the HEIF tiles, without a test framework or a device. Run check-tiles.sh.

private class Planes(size: Int, pixelStride: Int) {
  private val rowStride = size + 24
  val y = Plane(ByteBuffer.allocateDirect(rowStride * size), rowStride, 1)
  private val chroma = ByteBuffer.allocateDirect(rowStride * size)
  val u = Plane(chroma, rowStride, pixelStride)
  val v = if (pixelStride == 2) Plane(chroma.duplicate().apply { position(1) }.slice(), rowStride, 2)
  else Plane(ByteBuffer.allocateDirect(rowStride * size), rowStride, 1)

  /** The JFIF inverse, which decoders apply to full range BT.601. */
  fun color(x: Int, line: Int): List<Int> {
    fun sample(plane: Plane, column: Int, row: Int) =
      plane.buffer.get(row * plane.rowStride + column * plane.pixelStride).toInt() and 255
    val luma = sample(y, x, line)
    val cb = sample(u, x / 2, line / 2) - 128
    val cr = sample(v, x / 2, line / 2) - 128
    return listOf(luma + 1.402 * cr, luma - 0.344136 * cb - 0.714136 * cr, luma + 1.772 * cb)
      .map { it.roundToInt().coerceIn(0, 255) }
  }
}

private fun photo(width: Int, height: Int, color: (Int, Int) -> List<Int>): Pixels {
  val buffer = ByteBuffer.allocateDirect(width * height * 4)
  for (y in 0 until height) for (x in 0 until width) {
    for (value in color(x, y)) buffer.put(value.toByte())
    buffer.put(-1)
  }
  return Pixels(buffer, width, height)
}

private fun near(actual: List<Int>, expected: List<Int>, message: String) =
  check(actual.zip(expected).all { (a, b) -> abs(a - b) <= 3 }) { "$message: $actual instead of $expected" }

fun main() {
  // Blocks of two pixels, so that sharing color between neighbors loses nothing.
  val color = { x: Int, y: Int -> listOf(x / 2 * 37 % 256, y / 2 * 53 % 256, (x / 2 + y / 2) * 29 % 256) }
  val pixels = photo(22, 14, color)
  for (stride in 1..2) {
    val tile = YuvTile(16, 16)
    val top = 0
    for (left in listOf(0, 16)) {
      val planes = Planes(16, stride)
      tile.fill(pixels, left, top, planes.y, planes.u, planes.v)
      for (y in 0 until 16) for (x in 0 until 16) {
        val expected = color(minOf(left + x, 21), minOf(top + y, 13))
        near(planes.color(x, y), expected, "stride $stride, pixel ${left + x},${top + y}")
      }
    }
  }
  for (gray in listOf(0, 128, 255)) {
    val planes = Planes(16, 2)
    YuvTile(16, 16).fill(photo(16, 16) { _, _ -> listOf(gray, gray, gray) }, 0, 0, planes.y, planes.u, planes.v)
    check(planes.color(5, 5) == listOf(gray, gray, gray)) { "Gray $gray changed to ${planes.color(5, 5)}" }
  }
  check(runCatching { Pixels(ByteBuffer.allocateDirect(15), 2, 2) }.isFailure) { "A short buffer was accepted" }
  println("ok")
}
