package cc.evuo.granea.face

import android.content.Context
import android.net.Uri
import android.util.Log
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import org.json.JSONObject

// scripts/release/check-face-detection.ts starts the app with this extra and reads the tagged log line.
private const val CHECK_EXTRA = "cc.evuo.granea.faceCheck"
private const val CHECK_TAG = "GraneaFaceCheck"
// React Native names the bundled `assets/portrait.jpg` this way in release builds.
private const val CHECK_PHOTO = "assets_portrait"

private const val CHECK_MASK = 128

private const val MAX_FACES = 4
// Matches `maxPeople` in src/makeup/people.ts.
private const val MAX_PEOPLE = 10

class GraneaFaceLandmarksModule : Module() {
  // Loading the model takes longer than a scan, so one detector serves every photo.
  private sealed interface DetectorState {
    object Idle : DetectorState
    class Ready(val instance: FaceMeshDetector) : DetectorState
    object Closed : DetectorState
  }
  private var detector: DetectorState = DetectorState.Idle
  private var checked = false

  override fun definition() = ModuleDefinition {
    Name("GraneaFaceLandmarks")
    AsyncFunction("detect") { uri: String ->
      mapOf("faces" to detectShared(localPath(uri)))
    }
    // Group photos need a higher limit than a single scan. The panel asks once per photo, so this
    // detector is closed right away instead of keeping a second copy of the model in memory.
    AsyncFunction("detectPeople") { uri: String ->
      val path = localPath(uri)
      mapOf("faces" to FaceMeshDetector(applicationContext(), MAX_PEOPLE).use { it.detect(path) })
    }
    // What the functions below can find on this platform. iOS lists fewer.
    Constant("segments") { listOf("person", "hair", "sky", "object") }
    // The models are only needed while a tool opens, so they do not stay in memory.
    AsyncFunction("segmentPeople") { uri: String, width: Int, height: Int ->
      segment(Scene.PEOPLE, localPath(uri), width, height)
    }
    AsyncFunction("segmentObject") { uri: String, width: Int, height: Int ->
      segment(Scene.OBJECT, localPath(uri), width, height)
    }
    AsyncFunction("segmentSky") { uri: String, width: Int, height: Int ->
      segment(Scene.SKY, localPath(uri), width, height)
    }
    Constant("depth") { true }
    // Nearness of each place, `width * height` bytes, 255 for the closest. Only iOS reads the original.
    AsyncFunction("estimateDepth") { uri: String, _: String, width: Int, height: Int ->
      segment(Scene.DEPTH, localPath(uri), width, height)
    }
    OnCreate { checkRelease() }
    OnActivityEntersForeground { checkRelease() }
    OnDestroy {
      synchronized(this@GraneaFaceLandmarksModule) {
        val previous = detector
        detector = DetectorState.Closed
        if (previous is DetectorState.Ready) previous.instance.close()
      }
    }
  }

  private fun segment(scene: Scene, path: String, width: Int, height: Int): ByteArray =
    PhotoSegmenter(applicationContext(), scene).use { it.segment(path, width, height) }

  private fun localPath(uri: String): String {
    val parsed = Uri.parse(uri)
    require(parsed.scheme == "file")
    return File(requireNotNull(parsed.path)).canonicalPath
  }

  private fun applicationContext(): Context =
    appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  @Synchronized
  private fun detectShared(path: String): List<Map<String, Any>> {
    // Keep the lock through inference so teardown cannot close a detector in use.
    val instance = when (val state = detector) {
      DetectorState.Idle -> FaceMeshDetector(applicationContext(), MAX_FACES).also {
        detector = DetectorState.Ready(it)
      }
      is DetectorState.Ready -> state.instance
      DetectorState.Closed -> throw Exceptions.ReactContextLost()
    }
    return instance.detect(path)
  }

  /**
   * Release builds can fail every scan while debug builds work, because R8 removes what MediaPipe
   * looks up by name. When the launch intent asks for it, this scans the bundled sample portrait once
   * for a face, hair, sky and depth, and logs the outcome, so a script can test the shipped APK without driving the UI. It reads no
   * input from the intent, needs no permission, and writes only the one log line.
   */
  @Synchronized
  private fun checkRelease() {
    val activity = appContext.currentActivity ?: return
    if (checked || activity.intent?.getBooleanExtra(CHECK_EXTRA, false) != true) return
    checked = true
    val context = activity.applicationContext
    Thread {
      val result = JSONObject()
      try {
        val photo = samplePhoto(context).path
        val faces = detectShared(photo)
        val outline = (faces.firstOrNull()?.get("outline") as? List<*>)?.firstOrNull() as? List<*>
        result.put("faces", faces.size).put("outlinePoints", (outline?.size ?: 0) / 2)
        // A failure here ends in `error` below, which fails the release check.
        val people = segment(Scene.PEOPLE, photo, CHECK_MASK, CHECK_MASK)
        val half = people.size / 2
        result.put("person", share(people.copyOfRange(0, half))).put("hair", share(people.copyOfRange(half, people.size)))
        val subject = share(segment(Scene.OBJECT, photo, CHECK_MASK, CHECK_MASK))
        check(subject in 30..80) { "Unexpected U²-NetP coverage: $subject" }
        result.put("object", subject)
        result.put("sky", share(segment(Scene.SKY, photo, CHECK_MASK, CHECK_MASK)))
        result.put("depth", share(segment(Scene.DEPTH, photo, CHECK_MASK, CHECK_MASK)))
      } catch (error: Throwable) {
        result.put("error", error.toString())
      }
      Log.i(CHECK_TAG, result.toString())
    }.start()
  }

  /** Percentage of the mask that is more likely inside than outside. */
  private fun share(mask: ByteArray) = mask.count { it.toInt() and 0xFF > 127 } * 100 / mask.size

  private fun samplePhoto(context: Context): File {
    val id = context.resources.getIdentifier(CHECK_PHOTO, "drawable", context.packageName)
    require(id != 0) { "The sample portrait is not in this build." }
    val file = File(context.cacheDir, "face-check.jpg")
    context.resources.openRawResource(id).use { input -> file.outputStream().use { input.copyTo(it) } }
    return file
  }
}
