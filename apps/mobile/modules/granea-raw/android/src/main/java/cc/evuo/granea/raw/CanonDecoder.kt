package cc.evuo.granea.raw

import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.ShortBuffer
import java.util.function.Consumer

// A document picker may rename its cache copy. Identify CR2 by its TIFF and Canon headers.
internal fun <T : Any> withSensor(input: File, available: Long, develop: (SensorImage) -> T): T {
  RandomAccessFile(input, "r").use {
    if (it.length() < 16 || it.readInt() != 0x49492a00) return develop(DngImage(it))
    it.seek(8)
    if (it.readInt() != 0x43520200) return develop(DngImage(it))
  }
  return CanonDecoder.read(input, available, develop)
}

private object CanonDecoder {
  init { System.loadLibrary("granea_cr2") }

  private external fun unpack(path: ByteArray, available: Long, metadata: DoubleArray, consume: Consumer<ByteBuffer>): Int

  fun <T : Any> read(input: File, available: Long, develop: (SensorImage) -> T): T {
    var result: T? = null
    val info = DoubleArray(25)
    val status = unpack(input.path.toByteArray(), available, info) { bytes ->
      val sensor = CanonImage(info, bytes.order(ByteOrder.nativeOrder()).asShortBuffer())
      try { result = develop(sensor) } finally { sensor.release() }
    }
    return when (status) {
      0 -> checkNotNull(result)
      1 -> unsupported("Unsupported Canon sensor")
      2 -> throw RawException("ERR_RAW_SIZE", "Too many pixels")
      3 -> throw RawException("ERR_RAW_MEMORY", "Not enough memory for CR2")
      else -> damaged("Invalid CR2")
    }
  }
}

private class CanonImage(info: DoubleArray, private var data: ShortBuffer?) : SensorImage {
  override val active = Area(0, 0, info[0].toInt(), info[1].toInt())
  override val crop = active
  override val samples = 1
  override val orientation = when (info[2].toInt()) { 5 -> 8; 6 -> 6; 3 -> 3; else -> 1 }
  override val mosaic = IntArray(4) { info[5 + it].toInt() }
  override val profile = DngProfile(DoubleArray(3) { 1.0 / info[13 + it] }, listOf(6504.0),
    listOf(info.copyOfRange(16, 25)), emptyList(), emptyList(), DoubleArray(3) { 1.0 })
  override val recorded = profile.resolve()
  override val exposure = 0.0
  private val stride = info[3].toInt()
  private val black = FloatArray(4) { info[9 + it].toFloat() }
  private val scale = FloatArray(4) { 1f / (info[4].toFloat() - black[it]) }
  private val row = ShortArray(active.width)

  // A cached preview may outlive the native buffer. Retain only the color profile and dimensions.
  fun release() { data = null }

  override fun readRow(y: Int, output: FloatArray, gains: FloatArray?) {
    val source = checkNotNull(data)
    source.position(y * stride)
    source.get(row)
    for (x in row.indices) {
      val slot = (y and 1) * 2 + (x and 1)
      val linear = ((row[x].toInt() and 65535) - black[slot]) * scale[slot]
      output[x] = (linear * (gains?.get(mosaic[slot]) ?: 1f)).coerceIn(0f, 1f)
    }
  }
}
