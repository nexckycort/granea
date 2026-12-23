package cc.evuo.granea.encoder

import java.nio.ByteBuffer

/** Upright RGBA rows that belong to JavaScript, read in place so a photo is not copied once more. */
internal class Pixels(private val buffer: ByteBuffer, val width: Int, val height: Int) {
  init {
    require(width > 0 && height > 0 && buffer.capacity().toLong() == width.toLong() * height * 4)
  }

  fun all(): ByteBuffer = buffer.duplicate().apply { clear() }

  /** Fills [row] from ([left], [y]). Positions past the photo repeat its last column and row. */
  fun read(row: ByteArray, left: Int, y: Int) {
    val available = minOf(row.size / 4, width - left) * 4
    val source = buffer.duplicate()
    source.position((minOf(y, height - 1) * width + left) * 4)
    source.get(row, 0, available)
    for (index in available until row.size) row[index] = row[index - 4]
  }
}
