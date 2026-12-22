package cc.evuo.granea.raw

/**
 * A reduced negative kept in memory, so changing a setting does not read the sensor data again. It
 * averages blocks of sensor pixels by color in linear light, before the white balance.
 */
internal class DngPreview(private val image: SensorImage, maxSide: Int) {
  private val factor = image.reduction(maxSide)
  val width = image.crop.width / factor
  val height = image.crop.height / factor
  val orientation = image.orientation
  val recorded = image.recorded
  private val negative = FloatArray(width * height * 3)

  init {
    val line = FloatArray(image.active.width * image.samples)
    for (y in 0 until height) for (row in 0 until factor) add(image.crop.y + y * factor + row, y * width * 3, line)
    val mosaic = image.mosaic
    // Half of a Bayer cell is green, and red and blue have a quarter each.
    val weights = FloatArray(3) { color -> (if (mosaic == null) 1f else if (color == 1) 2f else 4f) / (factor * factor) }
    for (index in negative.indices) negative[index] *= weights[index % 3]
  }

  private fun add(source: Int, start: Int, line: FloatArray) {
    image.readRow(source, line, null)
    val mosaic = image.mosaic
    var from = image.crop.x
    for (to in start until start + width * 3 step 3) {
      for (index in from until from + factor) {
        if (mosaic != null) negative[to + mosaic[(source and 1) * 2 + (index and 1)]] += line[index]
        else for (color in 0..2) negative[to + color] += line[index * 3 + color]
      }
      from += factor
    }
  }

  fun recipe(stops: Double, balance: Balance?) = image.recipe(stops, balance)

  /** Same contract as the full development. */
  fun develop(recipe: Recipe, write: (Int, IntArray) -> Unit) {
    val gains = recipe.color.gains
    val rgb = FloatArray(width * 3)
    val pixels = IntArray(width)
    for (y in 0 until height) {
      val start = y * rgb.size
      for (index in rgb.indices) rgb[index] = minOf(1f, negative[start + index] * gains[index % 3])
      recipe.print(rgb, pixels)
      write(y, pixels)
    }
  }
}

/**
 * How many sensor pixels per side make one preview pixel so the longest side fits [maxSide]. Mosaics
 * need whole 2x2 cells, so they are always reduced.
 */
internal fun SensorImage.reduction(maxSide: Int): Int {
  val factor = minOf((maxOf(crop.width, crop.height) - 1) / maxSide + 1, crop.width, crop.height)
  return if (mosaic == null) factor else (factor + factor % 2).coerceAtMost(minOf(crop.width, crop.height) / 2 * 2)
}
