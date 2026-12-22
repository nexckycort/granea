package cc.evuo.granea.raw

internal interface SensorImage {
  val samples: Int
  val active: Area
  val crop: Area
  val mosaic: IntArray?
  val profile: DngProfile
  val recorded: DngColor
  val exposure: Double
  val orientation: Int
  fun readRow(y: Int, output: FloatArray, gains: FloatArray?)
}
