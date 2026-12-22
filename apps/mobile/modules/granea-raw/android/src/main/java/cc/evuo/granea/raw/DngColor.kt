package cc.evuo.granea.raw

import kotlin.math.abs
import kotlin.math.max

/** Camera color from the DNG tags, turned into white balance gains and one matrix to linear sRGB. */
internal class DngColor(val gains: FloatArray, val toSrgb: FloatArray, val light: Balance)

internal class DngProfile(
  val neutral: DoubleArray,
  val illuminants: List<Double?>,
  val colorMatrices: List<DoubleArray>,
  val calibrations: List<DoubleArray>,
  val forwardMatrices: List<DoubleArray>,
  val balance: DoubleArray
)

private val identity = doubleArrayOf(1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0)
private val bradford = doubleArrayOf(0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296)
private val d50 = doubleArrayOf(0.9642, 1.0, 0.8249)
private val d50ToSrgb = doubleArrayOf(
  3.1338561, -1.6168667, -0.4906146,
  -0.9787684, 1.9161415, 0.0334540,
  0.0719453, -0.2289914, 1.4052427
)

private fun multiply(a: DoubleArray, b: DoubleArray) =
  DoubleArray(9) { i -> (0..2).sumOf { a[i / 3 * 3 + it] * b[it * 3 + i % 3] } }

private fun apply(m: DoubleArray, v: DoubleArray) = DoubleArray(3) { r -> (0..2).sumOf { m[r * 3 + it] * v[it] } }

private fun diagonal(v: DoubleArray) = DoubleArray(9) { if (it % 4 == 0) v[it / 4] else 0.0 }

private fun invert(m: DoubleArray): DoubleArray {
  val a = m[4] * m[8] - m[5] * m[7]
  val b = m[5] * m[6] - m[3] * m[8]
  val c = m[3] * m[7] - m[4] * m[6]
  val determinant = m[0] * a + m[1] * b + m[2] * c
  if (!determinant.isFinite() || abs(determinant) < 1e-9) damaged("Singular color matrix")
  return doubleArrayOf(
    a, m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4],
    b, m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5],
    c, m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]
  ).also { for (index in it.indices) it[index] /= determinant }
}

/** McCamy's approximation, enough to weigh two calibration illuminants. */
private fun temperature(x: Double, y: Double): Double {
  val n = (x - 0.3320) / (0.1858 - y)
  return (((449 * n + 3525) * n + 6823.3) * n + 5520.33).let { if (it.isFinite()) it.coerceIn(1500.0, 50000.0) else 5000.0 }
}

/** EXIF LightSource codes used for DNG calibration illuminants. */
internal fun illuminantTemperature(code: Int): Double? = when (code) {
  17 -> 2856.0
  3 -> 2850.0
  24 -> 3200.0
  2, 14 -> 4150.0
  18 -> 4874.0
  23 -> 5003.0
  1, 4, 9, 20 -> 5503.0
  21, 10 -> 6504.0
  19 -> 6774.0
  22, 11 -> 7504.0
  else -> null
}

private fun DngProfile.blend(matrices: List<DoubleArray>, kelvin: Double): DoubleArray {
  val first = illuminants.getOrNull(0)
  val second = illuminants.getOrNull(1)
  if (matrices.size < 2 || first == null || second == null || first == second) return matrices[0]
  val weight = ((1 / kelvin - 1 / second) / (1 / first - 1 / second)).coerceIn(0.0, 1.0)
  return DoubleArray(9) { matrices[0][it] * weight + matrices[1][it] * (1 - weight) }
}

private fun DngProfile.calibration(kelvin: Double) =
  multiply(diagonal(balance), if (calibrations.isEmpty()) identity else blend(calibrations, kelvin))

/** What the sensor reads for a neutral surface, and the light that explains it. */
private class WhitePoint(val neutral: DoubleArray, val xyz: DoubleArray, val x: Double, val y: Double, val cameraToXyz: DoubleArray)

private fun DngProfile.whitePoint(neutral: DoubleArray): WhitePoint {
  // The white point selects the matrix that in turn gives the white point, so this converges on both.
  var x = 0.3457
  var y = 0.3585
  var white = d50
  var cameraToXyz = identity
  for (step in 0 until 30) {
    val kelvin = temperature(x, y)
    cameraToXyz = invert(multiply(calibration(kelvin), blend(colorMatrices, kelvin)))
    white = apply(cameraToXyz, neutral)
    val sum = white.sum()
    if (!sum.isFinite() || sum <= 0 || white[1] <= 0) damaged("Invalid color matrix")
    val nextX = white[0] / sum
    val nextY = white[1] / sum
    val moved = abs(nextX - x) + abs(nextY - y)
    x = nextX
    y = nextY
    if (moved < 1e-7) break
  }
  return WhitePoint(neutral, white, x, y, cameraToXyz)
}

/** The neutral the camera would have recorded under the chosen light. */
private fun DngProfile.neutralUnder(light: Balance): DoubleArray {
  val (x, y) = light.chromaticity()
  val kelvin = temperature(x, y)
  val camera = apply(multiply(calibration(kelvin), blend(colorMatrices, kelvin)), doubleArrayOf(x / y, 1.0, (1 - x - y) / y))
  val peak = camera.max()
  if (camera.any { !it.isFinite() } || peak <= 0) damaged("Invalid color matrix")
  // Extreme lights can fall outside what the sensor sees, where a channel would need endless gain.
  return DoubleArray(3) { (camera[it] / peak).coerceAtLeast(1.0 / 64) }
}

/**
 * Follows the "Mapping Camera Color Space to CIE XYZ Space" chapter of the DNG specification. The
 * white balance stored by the camera applies unless [chosen] replaces it.
 */
internal fun DngProfile.resolve(chosen: Balance? = null): DngColor {
  val peak = neutral.max()
  if (neutral.any { !it.isFinite() || it <= 0 || peak / it > 64 }) damaged("Invalid white balance")
  val point = whitePoint(if (chosen == null) DoubleArray(3) { neutral[it] / peak } else neutralUnder(chosen))
  val neutral = point.neutral

  val toD50 = if (forwardMatrices.isNotEmpty()) {
    val kelvin = temperature(point.x, point.y)
    val reference = invert(calibration(kelvin))
    val balanced = multiply(reference, diagonal(neutral))
    val inverse = diagonal(apply(reference, neutral).let { v -> DoubleArray(3) { 1 / v[it] } })
    multiply(blend(forwardMatrices, kelvin), multiply(inverse, balanced))
  } else {
    val from = apply(bradford, DoubleArray(3) { point.xyz[it] / point.xyz[1] })
    val to = apply(bradford, d50)
    val adapt = multiply(invert(bradford), multiply(diagonal(DoubleArray(3) { to[it] / from[it] }), bradford))
    multiply(adapt, multiply(point.cameraToXyz, diagonal(neutral)))
  }
  val matrix = multiply(d50ToSrgb, toD50)
  val result = FloatArray(9)
  for (row in 0..2) {
    // White balanced neutrals stay exactly neutral whatever rounding the tags carry.
    val sum = (0..2).sumOf { matrix[row * 3 + it] }
    if (!sum.isFinite() || sum < 1e-3) damaged("Invalid color matrix")
    for (column in 0..2) result[row * 3 + column] = (matrix[row * 3 + column] / sum).toFloat()
  }
  return DngColor(FloatArray(3) { max(1.0, 1 / neutral[it]).toFloat() }, result, balanceOf(point.x, point.y))
}
