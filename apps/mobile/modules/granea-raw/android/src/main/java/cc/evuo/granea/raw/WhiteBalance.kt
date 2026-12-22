package cc.evuo.granea.raw

import kotlin.math.hypot

/** Color of the light: its temperature, and how far it leans to green. A positive [tint] adds magenta to the photo. */
internal class Balance(kelvin: Double, tint: Double) {
  val kelvin = kelvin.coerceIn(1500.0, 50000.0)
  val tint = tint.coerceIn(-150.0, 150.0)
}

/** Tint units per unit of CIE 1960 distance, the scale photo editors share. */
private const val TINT_SCALE = 3000.0
private const val WARMEST = 1e6 / 1500
private const val COOLEST = 1e6 / 50000

/** Krystek's approximation of the Planckian locus in CIE 1960 uv. */
private fun locus(mired: Double): DoubleArray {
  val t = 1e6 / mired
  return doubleArrayOf(
    (0.860117757 + 1.54118254e-4 * t + 1.28641212e-7 * t * t) / (1 + 8.42420235e-4 * t + 7.08145163e-7 * t * t),
    (0.317398726 + 4.22806245e-5 * t + 4.20481691e-8 * t * t) / (1 - 2.89741816e-5 * t + 1.61456053e-7 * t * t)
  )
}

/** Unit vector that crosses the locus toward green. */
private fun normal(mired: Double): DoubleArray {
  val before = locus(mired - 0.05)
  val after = locus(mired + 0.05)
  val u = after[0] - before[0]
  val v = after[1] - before[1]
  val length = hypot(u, v)
  return doubleArrayOf(-v / length, u / length)
}

internal fun Balance.chromaticity(): DoubleArray {
  val mired = 1e6 / kelvin
  val point = locus(mired)
  val across = normal(mired)
  val u = point[0] + across[0] * tint / TINT_SCALE
  val v = point[1] + across[1] * tint / TINT_SCALE
  val scale = 2 * u - 8 * v + 4
  return doubleArrayOf(3 * u / scale, 2 * v / scale)
}

internal fun balanceOf(x: Double, y: Double): Balance {
  val scale = -2 * x + 12 * y + 3
  val u = 4 * x / scale
  val v = 6 * y / scale
  fun distance(mired: Double) = locus(mired).let { hypot(it[0] - u, it[1] - v) }
  // A coarse scan first, because the distance can have more than one minimum far from the locus.
  var best = COOLEST
  var mired = COOLEST
  while (mired <= WARMEST) {
    if (distance(mired) < distance(best)) best = mired
    mired += 5
  }
  var low = (best - 5).coerceAtLeast(COOLEST)
  var high = (best + 5).coerceAtMost(WARMEST)
  repeat(40) {
    val a = low + (high - low) / 3
    val b = high - (high - low) / 3
    if (distance(a) < distance(b)) high = b else low = a
  }
  val nearest = (low + high) / 2
  val point = locus(nearest)
  val across = normal(nearest)
  return Balance(1e6 / nearest, ((u - point[0]) * across[0] + (v - point[1]) * across[1]) * TINT_SCALE)
}
