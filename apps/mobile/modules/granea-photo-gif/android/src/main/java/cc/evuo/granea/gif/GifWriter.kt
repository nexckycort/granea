package cc.evuo.granea.gif

import java.io.OutputStream

/** Streams GIF89a frames with an RGB332 palette and bounded nine-bit LZW blocks. */
internal class GifWriter(
  private val stream: OutputStream,
  private val width: Int,
  private val height: Int,
  private val delay: Int
) {
  init {
    stream.write("GIF89a".toByteArray(Charsets.US_ASCII))
    word(width)
    word(height)
    stream.write(byteArrayOf(0xF7.toByte(), 0, 0))
    for (index in 0 until 256) {
      stream.write((index shr 5) * 255 / 7)
      stream.write(((index shr 2) and 7) * 255 / 7)
      stream.write((index and 3) * 255 / 3)
    }
    stream.write(byteArrayOf(0x21, 0xFF.toByte(), 11))
    stream.write("NETSCAPE2.0".toByteArray(Charsets.US_ASCII))
    stream.write(byteArrayOf(3, 1, 0, 0, 0))
  }

  fun frame(readRow: (Int, IntArray) -> Unit) {
    stream.write(byteArrayOf(0x21, 0xF9.toByte(), 4, 4))
    word(delay)
    stream.write(byteArrayOf(0, 0, 0x2C, 0, 0, 0, 0))
    word(width)
    word(height)
    stream.write(byteArrayOf(0, 8))

    val block = ByteArray(255)
    var length = 0
    var pending = 0
    var bits = 0
    fun flushBlock() {
      if (length == 0) return
      stream.write(length)
      stream.write(block, 0, length)
      length = 0
    }
    fun byte(value: Int) {
      block[length++] = value.toByte()
      if (length == block.size) flushBlock()
    }
    fun code(value: Int) {
      pending = pending or (value shl bits)
      bits += 9
      while (bits >= 8) {
        byte(pending and 255)
        pending = pending shr 8
        bits -= 8
      }
    }

    val row = IntArray(width)
    var literals = 0
    code(256)
    for (y in 0 until height) {
      readRow(y, row)
      for (pixel in row) {
        if (literals == 200) {
          // Reset before the decoder's dictionary requires ten-bit codes.
          code(256)
          literals = 0
        }
        code(((pixel ushr 16) and 0xE0) or ((pixel ushr 11) and 0x1C) or ((pixel ushr 6) and 0x03))
        literals++
      }
    }
    code(257)
    if (bits != 0) byte(pending)
    flushBlock()
    stream.write(0)
  }

  fun finish() = stream.write(0x3B)

  private fun word(value: Int) {
    stream.write(value and 255)
    stream.write((value shr 8) and 255)
  }
}
