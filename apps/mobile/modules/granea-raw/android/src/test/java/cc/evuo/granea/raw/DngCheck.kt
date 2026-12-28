package cc.evuo.granea.raw

import java.io.ByteArrayOutputStream
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs

// JVM checks via check-decoder.sh
private val srgb = listOf(3.2404542, -1.5371385, -0.4985314, -0.9692660, 1.8760108, 0.0415560, 0.0556434, -0.2040259, 1.0572252)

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
      Tag(50721, 10, srgb),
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

private fun develop(
  file: File, exposure: Double = 0.0, balance: Balance? = null, maxSide: Int = 0
): Triple<Int, Int, Array<IntArray>> = RandomAccessFile(file, "r").use {
  val image = DngImage(it)
  val preview = if (maxSide > 0) DngPreview(image, maxSide) else null
  val height = preview?.height ?: image.crop.height
  val rows = Array(height) { IntArray(0) }
  val write = { y: Int, row: IntArray -> rows[y] = row.copyOf() }
  val recipe = image.recipe(exposure, balance)
  if (preview == null) image.develop(recipe, write) else preview.develop(recipe, write)
  val width = preview?.width ?: image.crop.width
  check(rows.all { it.size == width }) { "Incomplete development" }
  Triple(width, height, rows)
}

private fun asShot(file: File) = RandomAccessFile(file, "r").use { DngImage(it).recorded.light }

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
    "exposure is applied to linear light in stops" to {
      val file = Dng(16, 16, code = flat(65535)).write()
      // Linear 0.25, 0.1 and 0.025, then 1, 0.4 and 0.1, in sRGB.
      develop(file, exposure = -1.0).third.forEach { row -> row.forEach { near(it, listOf(137, 89, 43)) } }
      develop(file, exposure = 1.0).third.forEach { row -> row.forEach { near(it, listOf(255, 170, 89)) } }
    },
    "exposure recovers tones that the default development clips" to {
      val file = Dng(16, 16, extra = listOf(Tag(50730, 10, listOf(1.0)))) { x, _, _ -> if (x < 8) 39321 else 52428 }.write()
      val plain = develop(file).third[8]
      check(plain[2] == plain[13])
      val darker = develop(file, exposure = -1.0).third[8]
      near(darker[2], List(3) { 203 })
      near(darker[13], List(3) { 231 })
    },
    "temperature and tint survive a round trip and match daylight" to {
      for (kelvin in listOf(2000.0, 2856.0, 4000.0, 5500.0, 6500.0, 9000.0, 12000.0)) for (tint in listOf(-80.0, 0.0, 10.0, 80.0)) {
        val (x, y) = Balance(kelvin, tint).chromaticity()
        val back = balanceOf(x, y)
        check(abs(back.kelvin - kelvin) < kelvin / 500 && abs(back.tint - tint) < 0.5) { "$kelvin/$tint became ${back.kelvin}/${back.tint}" }
      }
      val d65 = balanceOf(0.3127, 0.3290)
      check(abs(d65.kelvin - 6504) < 30 && d65.tint in 8.0..11.0) { "D65 is ${d65.kelvin}/${d65.tint}" }
      val a = balanceOf(0.44757, 0.40745)
      check(abs(a.kelvin - 2856) < 10 && abs(a.tint) < 1) { "A is ${a.kelvin}/${a.tint}" }
    },
    "choosing the recorded white balance changes nothing" to {
      val forward = listOf(0.4361, 0.3851, 0.1431, 0.2225, 0.7169, 0.0606, 0.0139, 0.0971, 0.7141)
      val neutral = Tag(50728, 5, listOf(0.7, 1.0, 0.8))
      for (extra in listOf(listOf(neutral), listOf(neutral, Tag(50964, 10, forward)))) {
        val file = Dng(16, 16, extra = extra) { x, y, sample -> flat(40000)(x, y, sample) }.write()
        val expected = develop(file).third
        develop(file, balance = asShot(file)).third.forEachIndexed { y, row -> row.forEachIndexed { x, pixel -> near(pixel, channels(expected[y][x])) } }
      }
    },
    "a higher temperature warms the photo and a higher tint adds magenta" to {
      val file = Dng(16, 16) { _, _, _ -> 20000 }.write()
      val shot = asShot(file)
      fun color(kelvin: Double, tint: Double) = channels(develop(file, balance = Balance(kelvin, tint)).third[8][8])
      val (red, green, blue) = color(shot.kelvin, shot.tint)
      check(abs(red - green) <= 1 && abs(blue - green) <= 1)
      color(9000.0, shot.tint).let { (r, _, b) -> check(r > b + 10) { "9000 K gave $r/$b" } }
      color(4000.0, shot.tint).let { (r, _, b) -> check(b > r + 10) { "4000 K gave $r/$b" } }
      color(shot.kelvin, shot.tint + 50).let { (r, g, b) -> check(g < r - 5 && g < b - 5) { "tint gave $r/$g/$b" } }
      for (kelvin in listOf(1500.0, 50000.0)) for (tint in listOf(-150.0, 150.0)) color(kelvin, tint)
    },
    "previews fit the requested side and match the full development" to {
      for (samples in listOf(1, 3)) for (tile in listOf(null, 16 to 16)) {
        val file = Dng(70, 46, samples = samples, tile = tile, extra = listOf(Tag(50719, 4, listOf(3, 1)), Tag(50720, 4, listOf(62, 42)))) { x, y, sample ->
          (scene[if (samples == 3) sample else listOf(0, 1, 1, 2)[(y and 1) * 2 + (x and 1)]] * 65535).toInt()
        }.write()
        val (width, height, rows) = develop(file, maxSide = 20)
        check(width <= 20 && width == 62 / (62 / width) && height in 10..14) { "$width x $height" }
        rows.forEach { row -> row.forEach { near(it, encoded) } }
        val adjusted = develop(file, 0.7, Balance(4200.0, 20.0)).third[20][30]
        develop(file, 0.7, Balance(4200.0, 20.0), 20).third.forEach { row -> row.forEach { near(it, channels(adjusted)) } }
      }
      check(develop(Dng(20, 12, samples = 3) { _, _, _ -> 9 }.write(), maxSide = 20).first == 20)
      // Thin strip.
      check(develop(Dng(400, 8, code = flat(65535)).write(), maxSide = 10).second == 1)
    },
    "forward matrices and dual illuminants keep neutrals neutral" to {
      val forward = listOf(0.4361, 0.3851, 0.1431, 0.2225, 0.7169, 0.0606, 0.0139, 0.0971, 0.7141)
      val file = Dng(16, 16, extra = listOf(
        Tag(50778, 3, listOf(17)), Tag(50779, 3, listOf(21)), Tag(50964, 10, forward.chunked(3).flatMap { it.reversed() }), Tag(50965, 10, forward),
        Tag(50722, 10, srgb)
      ), code = flat(65535))
      val negative = file.write()
      develop(negative).third.forEach { row -> row.forEach { near(it, encoded, 2) } }
      // Red and blue mix between illuminants.
      RandomAccessFile(negative, "r").use {
        val matrix = DngImage(it).recipe(0.0, Balance(4000.0, 0.0)).color.toSrgb
        check(matrix[0] in 0.2f..0.8f && matrix[2] in 0.2f..0.8f)
      }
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
      for (size in listOf(listOf(1, 8), listOf(8, 1))) {
        fails("ERR_RAW_FORMAT", with(Tag(50720, 4, size), Tag(50719, 4, listOf(0, 0))))
      }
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
      RandomAccessFile(file, "r").use { input -> DngImage(input).let { it.develop(it.recipe(0.0, null)) { y, _ -> last = y } } }
      check(last == 3999)
      val previewStarted = System.nanoTime()
      val preview = RandomAccessFile(file, "r").use { DngPreview(DngImage(it), 1280) }
      // The file is closed: later adjustments only use what is in memory.
      val adjusted = System.nanoTime()
      preview.develop(preview.recipe(0.5, Balance(4000.0, 5.0))) { y, _ -> last = y }
      check(last == 665)
      println("     ${(previewStarted - started) / 1_000_000} ms, preview ${(adjusted - previewStarted) / 1_000_000} ms, adjustment ${(System.nanoTime() - adjusted) / 1_000_000} ms, heap limit ${Runtime.getRuntime().maxMemory() / 1_000_000} MB")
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
