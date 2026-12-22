package cc.evuo.granea.raw

import java.io.ByteArrayOutputStream
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs

// Plain JVM checks for the DNG decoder, without a test framework or a device. Run check-decoder.sh.

private class Tag(val id: Int, val type: Int, val values: List<Number>)

private class Dng(
  val width: Int, val height: Int, val little: Boolean = true, val bits: Int = 16, val samples: Int = 1,
  val tile: Pair<Int, Int>? = null, val rowsPerStrip: Int = height, val extra: List<Tag> = emptyList(),
  val without: Set<Int> = emptySet(), val code: (Int, Int, Int) -> Int
) {
  private fun size(type: Int) = when (type) { 1, 7 -> 1; 3 -> 2; 5, 10 -> 8; else -> 4 }

  private fun pack(x0: Int, y0: Int, columns: Int, rows: Int): ByteArray {
    val out = ByteArrayOutputStream()
    for (y in y0 until y0 + rows) {
      var pending = 0L
      var available = 0
      for (x in x0 until x0 + columns) for (sample in 0 until samples) {
        val value = if (x < width && y < height) code(x, y, sample) else 0
        if (bits == 16 && little) { out.write(value and 255); out.write(value shr 8); continue }
        pending = (pending shl bits) or value.toLong()
        available += bits
        while (available >= 8) { available -= 8; out.write((pending shr available).toInt() and 255) }
        pending = pending and ((1L shl available) - 1)
      }
      if (available > 0) out.write((pending shl (8 - available)).toInt() and 255)
    }
    return out.toByteArray()
  }

  fun write(): File {
    val segments = mutableListOf<ByteArray>()
    if (tile == null) {
      for (y in 0 until height step rowsPerStrip) segments += pack(0, y, width, minOf(rowsPerStrip, height - y))
    } else {
      for (y in 0 until height step tile.second) for (x in 0 until width step tile.first) segments += pack(x, y, tile.first, tile.second)
    }
    var at = 8
    val starts = segments.map { segment -> at.also { at += segment.size + segment.size % 2 } }
    val bytes = segments.map { it.size }
    val base = listOf(
      Tag(254, 4, listOf(0)), Tag(256, 4, listOf(width)), Tag(257, 4, listOf(height)),
      Tag(258, 3, List(samples) { bits }), Tag(259, 3, listOf(1)), Tag(262, 3, listOf(if (samples == 1) 32803 else 34892)),
      Tag(277, 3, listOf(samples)), Tag(50706, 1, listOf(1, 4, 0, 0)),
      // An sRGB sensor under D65, so developed colors equal the encoded scene.
      Tag(50721, 10, listOf(3.2404542, -1.5371385, -0.4985314, -0.9692660, 1.8760108, 0.0415560, 0.0556434, -0.2040259, 1.0572252)),
      Tag(50728, 5, listOf(1.0, 1.0, 1.0)), Tag(50778, 3, listOf(21))
    ) + (if (samples == 1) listOf(Tag(33421, 3, listOf(2, 2)), Tag(33422, 1, listOf(0, 1, 1, 2))) else emptyList()) +
      if (tile == null) listOf(Tag(273, 4, starts), Tag(279, 4, bytes), Tag(278, 4, listOf(rowsPerStrip)))
      else listOf(Tag(322, 4, listOf(tile.first)), Tag(323, 4, listOf(tile.second)), Tag(324, 4, starts), Tag(325, 4, bytes))
    val replaced = extra.map { it.id }.toSet() + without
    val tags = (base.filter { it.id !in replaced } + extra).sortedBy { it.id }
    val directory = at
    var spill = directory + 2 + tags.size * 12 + 4
    val total = spill + tags.sumOf { (size(it.type) * it.values.size).let { n -> if (n > 4) n else 0 } }
    val out = ByteBuffer.allocate(total).order(if (little) ByteOrder.LITTLE_ENDIAN else ByteOrder.BIG_ENDIAN)
    out.put((if (little) "II" else "MM").toByteArray()).putShort(42).putInt(directory)
    segments.forEachIndexed { index, segment -> out.position(starts[index]); out.put(segment) }
    tags.forEachIndexed { index, tag ->
      out.position(directory + 2 + index * 12)
      out.putShort(tag.id.toShort()).putShort(tag.type.toShort()).putInt(tag.values.size)
      val length = size(tag.type) * tag.values.size
      if (length > 4) { out.putInt(spill); out.position(spill); spill += length }
      for (value in tag.values) when (tag.type) {
        1, 7 -> out.put(value.toByte())
        3 -> out.putShort(value.toInt().toShort())
        5, 10 -> out.putInt(Math.round(value.toDouble() * 10_000_000).toInt()).putInt(10_000_000)
        else -> out.putInt(value.toInt())
      }
    }
    out.position(directory)
    out.putShort(tags.size.toShort())
    return File.createTempFile("granea-check", ".dng").apply { deleteOnExit(); writeBytes(out.array()) }
  }
}

private fun develop(file: File): Triple<Int, Int, Array<IntArray>> = RandomAccessFile(file, "r").use {
  val image = DngImage(it)
  val rows = Array(image.crop.height) { IntArray(0) }
  image.develop { y, row -> rows[y] = row.copyOf() }
  Triple(image.crop.width, image.crop.height, rows)
}

private fun channels(pixel: Int) = listOf(pixel shr 16 and 255, pixel shr 8 and 255, pixel and 255)

private fun near(pixel: Int, expected: List<Int>, tolerance: Int = 1) {
  val actual = channels(pixel)
  check(actual.zip(expected).all { (a, b) -> abs(a - b) <= tolerance }) { "expected $expected, got $actual" }
}

private fun fails(code: String, file: File) {
  val error = runCatching { develop(file) }.exceptionOrNull()
  check(error is RawException && error.code == code) { "expected $code, got $error" }
}

// Linear 0.5, 0.2 and 0.05 in sRGB.
private val scene = listOf(0.5, 0.2, 0.05)
private val encoded = listOf(188, 124, 63)
private fun flat(white: Int, black: Int = 0) = { x: Int, y: Int, _: Int ->
  (black + scene[listOf(0, 1, 1, 2)[(y and 1) * 2 + (x and 1)]] * (white - black)).toInt()
}

private fun gainMap(top: Int, left: Int, gains: List<Float>, flags: Int = 0, id: Int = 9): List<Number> {
  val out = ByteBuffer.allocate(4 + 16 + 76 + gains.size * 4)
  out.putInt(1).putInt(id).putInt(0x01030000).putInt(flags).putInt(76 + gains.size * 4)
  for (value in listOf(top, left, 32, 32, 0, 1, 2, 2, 1, gains.size)) out.putInt(value)
  for (value in listOf(1.0, 1.0, 0.0, 0.0)) out.putDouble(value)
  out.putInt(1)
  gains.forEach { out.putFloat(it) }
  return out.array().toList()
}

fun main() {
  val checks = linkedMapOf<String, () -> Unit>(
    "every depth, byte order and layout gives the same color, including the edges" to {
      for (little in listOf(true, false)) for (bits in listOf(8, 10, 12, 14, 16)) for (tile in listOf(null, 16 to 16, 48 to 32)) {
        val (width, height, rows) = develop(Dng(34, 22, little, bits, tile = tile, rowsPerStrip = 5, code = flat((1 shl bits) - 1)).write())
        check(width == 34 && height == 22)
        for (row in rows) for (pixel in row) near(pixel, encoded, if (bits < 12) 6 else 1)
      }
    },
    "full color images skip the demosaic" to {
      val (_, _, rows) = develop(Dng(20, 12, samples = 3) { x, _, sample -> if (x == 7) 65535 else (scene[sample] * 65535).toInt() }.write())
      near(rows[5][6], encoded)
      near(rows[5][7], listOf(255, 255, 255))
      near(rows[5][8], encoded)
    },
    "every Bayer phase is recognized" to {
      for (pattern in listOf(listOf(0, 1, 1, 2), listOf(2, 1, 1, 0), listOf(1, 0, 2, 1), listOf(1, 2, 0, 1))) {
        val file = Dng(16, 16, extra = listOf(Tag(33422, 1, pattern))) { x, y, _ -> (scene[pattern[(y and 1) * 2 + (x and 1)]] * 65535).toInt() }
        develop(file.write()).third.forEach { row -> row.forEach { near(it, encoded) } }
      }
    },
    "masked borders, black level, white level and crop are honored" to {
      val inner = flat(4000, 200)
      val file = Dng(40, 30, extra = listOf(
        Tag(50829, 4, listOf(4, 6, 28, 38)), Tag(50714, 3, listOf(200)), Tag(50717, 3, listOf(4000)),
        Tag(50719, 3, listOf(3, 1)), Tag(50720, 3, listOf(20, 16))
      )) { x, y, sample -> if (x < 6 || y < 4) 65535 else inner(x - 6, y - 4, sample) }
      val (width, height, rows) = develop(file.write())
      check(width == 20 && height == 16)
      rows.forEach { row -> row.forEach { near(it, encoded) } }
    },
    "a gray card is gray and blown highlights stay neutral after white balance" to {
      val neutral = listOf(0.5, 1.0, 0.6)
      for (level in listOf(0.4, 1.0)) {
        val file = Dng(16, 16, extra = listOf(Tag(50728, 5, neutral))) { x, y, _ ->
          (if (level == 1.0) 65535.0 else neutral[listOf(0, 1, 1, 2)[(y and 1) * 2 + (x and 1)]] * level * 65535).toInt()
        }
        val expected = if (level == 1.0) 255 else 170
        develop(file.write()).third.forEach { row -> row.forEach { near(it, List(3) { expected }) } }
      }
    },
    "forward matrices and dual illuminants keep neutrals neutral" to {
      val forward = listOf(0.4361, 0.3851, 0.1431, 0.2225, 0.7169, 0.0606, 0.0139, 0.0971, 0.7141)
      val file = Dng(16, 16, extra = listOf(
        Tag(50778, 3, listOf(17)), Tag(50779, 3, listOf(21)), Tag(50964, 10, forward), Tag(50965, 10, forward),
        Tag(50722, 10, listOf(3.2404542, -1.5371385, -0.4985314, -0.9692660, 1.8760108, 0.0415560, 0.0556434, -0.2040259, 1.0572252))
      ), code = flat(65535))
      develop(file.write()).third.forEach { row -> row.forEach { near(it, encoded, 2) } }
    },
    "the linearization table and baseline exposure apply" to {
      val half = Dng(16, 16, bits = 8, extra = listOf(
        Tag(50712, 3, List(256) { it * 257 }), Tag(50717, 4, listOf(65535)), Tag(50730, 10, listOf(1.0))
      )) { _, _, _ -> 64 }
      develop(half.write()).third.forEach { row -> row.forEach { near(it, listOf(188, 188, 188)) } }
    },
    "lens shading maps correct their own mosaic position" to {
      val file = Dng(32, 32, extra = listOf(Tag(51009, 7, gainMap(0, 0, listOf(2f, 2f))))) { x, y, _ ->
        ((if (x % 2 == 0 && y % 2 == 0) 0.2 else 0.4) * 65535).toInt()
      }
      develop(file.write()).third.forEach { row -> row.forEach { near(it, listOf(170, 170, 170)) } }
    },
    "unsupported and hostile files fail with a code instead of a wrong photo" to {
      val plain = flat(65535)
      fun with(vararg tags: Tag) = Dng(16, 16, extra = tags.toList(), code = plain).write()
      fails("ERR_RAW_COMPRESSED", with(Tag(259, 3, listOf(7))))
      fails("ERR_RAW_FORMAT", Dng(16, 16, without = setOf(50706), code = plain).write())
      fails("ERR_RAW_FORMAT", Dng(16, 16, without = setOf(50721), code = plain).write())
      fails("ERR_RAW_FORMAT", with(Tag(33421, 3, listOf(6, 6)), Tag(33422, 1, List(36) { it % 3 })))
      fails("ERR_RAW_FORMAT", with(Tag(51009, 7, gainMap(0, 0, listOf(1f), id = 6))))
      develop(with(Tag(51009, 7, gainMap(0, 0, listOf(1f), flags = 1, id = 6))))
      fails("ERR_RAW_SIZE", with(Tag(256, 4, listOf(100_000)), Tag(257, 4, listOf(100_000))))
      fails("ERR_RAW_DAMAGED", with(Tag(273, 4, listOf(-16))))
      fails("ERR_RAW_DAMAGED", with(Tag(257, 4, listOf(4000))))
      fails("ERR_RAW_DAMAGED", with(Tag(50714, 3, listOf(65535))))
      fails("ERR_RAW_DAMAGED", with(Tag(50728, 5, listOf(0.0, 1.0, 1.0))))
      fails("ERR_RAW_DAMAGED", with(Tag(50720, 4, listOf(900, 900)), Tag(50719, 4, listOf(0, 0))))
      val jpeg = File.createTempFile("granea-check", ".jpg").apply { deleteOnExit(); writeBytes(ByteArray(64) { -1 }) }
      fails("ERR_RAW_FORMAT", jpeg)
    },
    "random corruption and truncation never escape as anything but a decoding error" to {
      val source = Dng(24, 24, extra = listOf(Tag(51009, 7, gainMap(0, 0, listOf(1f, 2f)))), code = flat(65535)).write()
      val original = source.readBytes()
      val random = java.util.Random(7)
      val file = File.createTempFile("granea-check", ".dng").apply { deleteOnExit() }
      repeat(20_000) { step ->
        val bytes = if (step % 4 == 0) original.copyOf(random.nextInt(original.size)) else original.copyOf()
        // The directory follows the 1152 bytes of pixels.
        if (bytes.isNotEmpty()) repeat(1 + random.nextInt(4)) {
          val from = if (bytes.size > 1160) 1160 else 0
          bytes[if (random.nextInt(8) == 0) random.nextInt(minOf(8, bytes.size)) else from + random.nextInt(bytes.size - from)] = random.nextInt(256).toByte()
        }
        file.writeBytes(bytes)
        val error = runCatching { develop(file) }.exceptionOrNull()
        if (error != null && error !is RawException) throw IllegalStateException("step $step", error)
      }
    },
    "every orientation lands on the upright photo" to {
      // Upright 3x2 photo, stored as the sensor saw it for each EXIF value.
      val upright = listOf(listOf(1, 2, 3), listOf(4, 5, 6))
      val stored = mapOf(
        1 to listOf(listOf(1, 2, 3), listOf(4, 5, 6)), 2 to listOf(listOf(3, 2, 1), listOf(6, 5, 4)),
        3 to listOf(listOf(6, 5, 4), listOf(3, 2, 1)), 4 to listOf(listOf(4, 5, 6), listOf(1, 2, 3)),
        5 to listOf(listOf(1, 4), listOf(2, 5), listOf(3, 6)), 6 to listOf(listOf(3, 6), listOf(2, 5), listOf(1, 4)),
        7 to listOf(listOf(6, 3), listOf(5, 2), listOf(4, 1)), 8 to listOf(listOf(4, 1), listOf(5, 2), listOf(6, 3))
      )
      for ((value, rows) in stored) {
        val placement = Orientation(value, rows[0].size, rows.size)
        check(placement.outputWidth == 3 && placement.outputHeight == 2)
        val output = List(2) { MutableList(3) { 0 } }
        rows.forEachIndexed { y, row ->
          (if (placement.reversed) row.reversed() else row).forEachIndexed { index, pixel ->
            if (placement.swapped) output[index][placement.line(y)] = pixel else output[placement.line(y)][index] = pixel
          }
        }
        check(output == upright) { "orientation $value gave $output" }
      }
    },
    "a 24 MP photo develops in a small heap" to {
      val file = File.createTempFile("granea-check", ".dng").apply { deleteOnExit() }
      val small = Dng(6000, 16, extra = listOf(Tag(257, 4, listOf(4000)), Tag(278, 4, listOf(4000)), Tag(273, 4, listOf(1_000_000)), Tag(279, 4, listOf(48_000_000))), code = flat(65535)).write()
      small.copyTo(file, overwrite = true)
      RandomAccessFile(file, "rw").use { it.setLength(49_000_000) }
      val started = System.nanoTime()
      var last = 0
      RandomAccessFile(file, "r").use { input -> DngImage(input).develop { y, _ -> last = y } }
      check(last == 3999)
      println("     ${(System.nanoTime() - started) / 1_000_000} ms, heap limit ${Runtime.getRuntime().maxMemory() / 1_000_000} MB")
    }
  )
  var failed = 0
  for ((name, run) in checks) {
    val error = runCatching(run).exceptionOrNull()
    println((if (error == null) "ok   " else "FAIL ") + name)
    if (error != null) { failed++; error.printStackTrace(System.out) }
  }
  if (failed > 0) kotlin.system.exitProcess(1)
}
