package cc.evuo.granea.face

import android.content.Context
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.facelandmarker.FaceLandmarker
import java.io.Closeable

private const val MODEL = "face_landmarker.task"
private const val MAX_EDGE = 2048

/** Runs MediaPipe Face Landmarker on the CPU with the model bundled in the app's assets. */
internal class FaceMeshDetector(context: Context, maxFaces: Int) : Closeable {
  private val landmarker: FaceLandmarker

  init {
    landmarker = FaceLandmarker.createFromOptions(
      context,
      FaceLandmarker.FaceLandmarkerOptions.builder()
        .setBaseOptions(BaseOptions.builder().setModelAssetBuffer(readModel(context, MODEL)).build())
        .setRunningMode(RunningMode.IMAGE)
        .setNumFaces(maxFaces)
        .build()
    )
  }

  @Synchronized
  fun detect(path: String): List<Map<String, Any>> {
    val bitmap = decodeBounded(path, MAX_EDGE)
    try {
      return landmarker.detect(BitmapImageBuilder(bitmap).build()).faceLandmarks().map(FaceMesh::describe)
    } finally {
      bitmap.recycle()
    }
  }

  override fun close() = landmarker.close()
}
