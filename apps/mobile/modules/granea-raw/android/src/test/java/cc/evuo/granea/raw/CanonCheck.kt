package cc.evuo.granea.raw

import java.io.File
import java.security.MessageDigest

/** Run with a local Canon Bayer CR2 fixture. Never bundle a photographer's original. */
fun main(args: Array<String>) {
  val input = File(args.single())
  fun digest() = input.inputStream().use { source ->
    val hash = MessageDigest.getInstance("SHA-256")
    val buffer = ByteArray(65536)
    while (true) {
      val size = source.read(buffer)
      if (size < 0) break
      hash.update(buffer, 0, size)
    }
    hash.digest()
  }
  val original = digest()
  val preview = withSensor(input, Long.MAX_VALUE) { image ->
    val placement = Orientation(image.orientation, image.crop.width, image.crop.height)
    var rows = 0
    image.develop(image.recipe(0.0, null)) { _, pixels ->
      check(pixels.size == image.crop.width)
      rows++
    }
    check(rows == image.crop.height)
    println("Developed ${placement.outputWidth} x ${placement.outputHeight}")
    DngPreview(image, 1280)
  }
  fun exposure(stops: Double): Long {
    var value = 0L
    preview.develop(preview.recipe(stops, null)) { _, row ->
      for (pixel in row) value += (pixel shr 8) and 255
    }
    return value
  }
  check(exposure(0.0) > exposure(-1.0))
  check(digest().contentEquals(original))
  check(runCatching { withSensor(input, 0) { true } }.exceptionOrNull().let { it is RawException && it.code == "ERR_RAW_MEMORY" })
  println("Preview, exposure, memory guard and original verified")
}
