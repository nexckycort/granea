package cc.evuo.granea.face

import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class GraneaFaceLandmarksModule : Module() {
  // Loading the model takes longer than a scan, so one detector serves every photo.
  private var detector: FaceMeshDetector? = null

  override fun definition() = ModuleDefinition {
    Name("GraneaFaceLandmarks")
    AsyncFunction("detect") { uri: String ->
      val parsed = Uri.parse(uri)
      require(parsed.scheme == "file")
      val path = File(requireNotNull(parsed.path)).canonicalPath
      mapOf("faces" to shared().detect(path))
    }
    OnDestroy {
      synchronized(this@GraneaFaceLandmarksModule) {
        detector?.close()
        detector = null
      }
    }
  }

  @Synchronized
  private fun shared(): FaceMeshDetector {
    val context = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
    return detector ?: FaceMeshDetector(context).also { detector = it }
  }
}
