package cc.evuo.granea.raw

import java.io.RandomAccessFile

/** Codes are turned into messages by `src/import/raw-file.ts`. */
internal class RawException(val code: String, message: String, cause: Throwable? = null) : Exception(message, cause)

internal fun unsupported(message: String): Nothing = throw RawException("ERR_RAW_FORMAT", message)
internal fun damaged(message: String): Nothing = throw RawException("ERR_RAW_DAMAGED", message)

private const val MAX_DIRECTORIES = 32
private const val MAX_ENTRIES = 4096
private const val MAX_VALUE_BYTES = 16L * 1024 * 1024

/** Reads TIFF directories. Every offset and count comes from the file, so each is checked before use. */
internal class Tiff(private val file: RandomAccessFile) {
  class Entry(val type: Int, val count: Long, val offset: Long)
  class Directory(val entries: Map<Int, Entry>)

  val length = file.length()
  val littleEndian: Boolean
  /** The first directory, then every other one it links to. */
  val directories: List<Directory>

  init {
    if (length < 8) unsupported("Not a TIFF file")
    val header = bytes(0, 4)
    littleEndian = when {
      header[0] == 'I'.code.toByte() && header[1] == 'I'.code.toByte() -> true
      header[0] == 'M'.code.toByte() && header[1] == 'M'.code.toByte() -> false
      else -> unsupported("Not a TIFF file")
    }
    if (integer(header, 2, 2) != 42L) unsupported("Not a TIFF file")

    val found = mutableListOf<Directory>()
    val visited = mutableSetOf<Long>()
    val queue = ArrayDeque(listOf(integer(bytes(4, 4), 0, 4)))
    while (queue.isNotEmpty() && found.size < MAX_DIRECTORIES) {
      val offset = queue.removeFirst()
      if (offset == 0L || !visited.add(offset)) continue
      val count = integer(bytes(offset, 2), 0, 2).toInt()
      if (count > MAX_ENTRIES) damaged("Too many directory entries")
      val body = bytes(offset + 2, count * 12 + 4)
      val entries = HashMap<Int, Entry>()
      for (index in 0 until count) {
        val at = index * 12
        val type = integer(body, at + 2, 2).toInt()
        val size = typeSize(type)
        if (size == 0) continue
        val values = integer(body, at + 4, 4)
        val inline = values * size <= 4
        entries[integer(body, at, 2).toInt()] =
          Entry(type, values, if (inline) offset + 2 + at + 8 else integer(body, at + 8, 4))
      }
      val directory = Directory(entries)
      found += directory
      numbers(directory, SUB_IFDS)?.forEach { queue += it.toLong() }
      queue += integer(body, count * 12, 4)
    }
    if (found.isEmpty()) damaged("No directories")
    directories = found
  }

  fun bytes(offset: Long, count: Int): ByteArray {
    if (offset < 0 || count < 0 || offset > length - count) damaged("Data outside the file")
    return ByteArray(count).also {
      file.seek(offset)
      file.readFully(it)
    }
  }

  /** Reads into an existing buffer, for data whose bounds were already checked. */
  fun read(offset: Long, buffer: ByteArray, count: Int) {
    file.seek(offset)
    file.readFully(buffer, 0, count)
  }

  fun raw(directory: Directory, tag: Int): ByteArray? {
    val entry = directory.entries[tag] ?: return null
    val size = entry.count * typeSize(entry.type)
    if (size > MAX_VALUE_BYTES) damaged("Oversized tag $tag")
    return bytes(entry.offset, size.toInt())
  }

  fun numbers(directory: Directory, tag: Int): DoubleArray? {
    val data = raw(directory, tag) ?: return null
    val type = directory.entries.getValue(tag).type
    val size = typeSize(type)
    return DoubleArray(data.size / size) { index ->
      val at = index * size
      when (type) {
        6 -> data[at].toDouble()
        8 -> integer(data, at, 2).toShort().toDouble()
        9 -> integer(data, at, 4).toInt().toDouble()
        5 -> integer(data, at, 4).toDouble() / integer(data, at + 4, 4)
        10 -> integer(data, at, 4).toInt().toDouble() / integer(data, at + 4, 4).toInt()
        11 -> Float.fromBits(integer(data, at, 4).toInt()).toDouble()
        12 -> Double.fromBits(integer(data, at, 8))
        else -> integer(data, at, size).toDouble()
      }
    }
  }

  fun number(directory: Directory, tag: Int): Double? = numbers(directory, tag)?.firstOrNull()

  private fun integer(data: ByteArray, at: Int, size: Int): Long {
    var value = 0L
    for (index in 0 until size) {
      val byte = data[at + if (littleEndian) size - 1 - index else index]
      value = (value shl 8) or (byte.toLong() and 255)
    }
    return value
  }

  private fun typeSize(type: Int) = when (type) {
    1, 2, 6, 7 -> 1
    3, 8 -> 2
    4, 9, 11, 13 -> 4
    5, 10, 12 -> 8
    else -> 0
  }

  companion object {
    const val SUB_IFDS = 330
  }
}
