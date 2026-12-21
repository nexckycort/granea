package cc.evuo.granea.face

import com.google.mediapipe.tasks.components.containers.NormalizedLandmark

/**
 * Indices into MediaPipe's 478-point face mesh for the regions Granea stores. The mesh topology is
 * fixed, so every ring below lists neighbouring points in order around its region.
 */
internal object FaceMesh {
  private val outline = intArrayOf(
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
    152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109
  )
  private val lipsOuter = intArrayOf(61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185)
  private val lipsInner = intArrayOf(78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191)
  // "Right" and "left" are the subject's, as in MediaPipe's own connection tables.
  private val rightEye = intArrayOf(33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246)
  private val leftEye = intArrayOf(362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398)
  private val rightBrow = intArrayOf(70, 63, 105, 66, 107, 55, 65, 52, 53, 46)
  private val leftBrow = intArrayOf(300, 293, 334, 296, 336, 285, 295, 282, 283, 276)
  // The iris centre first, then four points on its rim.
  private val rightIris = intArrayOf(468, 469, 470, 471, 472)
  private val leftIris = intArrayOf(473, 474, 475, 476, 477)
  // From between the eyes down to the tip, and across the base from one nostril to the other. These
  // are the mesh points nearest to the nose contours of the detector the makeup shapes were tuned on.
  private val noseBridge = intArrayOf(168, 6, 197, 195, 5, 4)
  private val noseBase = intArrayOf(98, 97, 2, 326, 327)

  /** The neutral result shared with the iOS detector: normalized `x0,y0,x1,y1…` polylines per region. */
  fun describe(points: List<NormalizedLandmark>): Map<String, Any> {
    fun line(indices: IntArray): List<Double> =
      indices.filter { it < points.size }.flatMap { listOf(points[it].x().toDouble(), points[it].y().toDouble()) }
    val left = points.minOf { it.x() }.toDouble()
    val top = points.minOf { it.y() }.toDouble()
    return mapOf(
      "bounds" to listOf(left, top, points.maxOf { it.x() } - left, points.maxOf { it.y() } - top),
      "outline" to listOf(line(outline)),
      "lipsOuter" to listOf(line(lipsOuter)),
      "lipsInner" to listOf(line(lipsInner)),
      "eyes" to listOf(listOf(line(rightEye)), listOf(line(leftEye))),
      "brows" to listOf(listOf(line(rightBrow)), listOf(line(leftBrow))),
      "irises" to listOf(listOf(line(rightIris)), listOf(line(leftIris))),
      "noseBridge" to listOf(line(noseBridge)),
      "noseBase" to listOf(line(noseBase))
    )
  }
}
