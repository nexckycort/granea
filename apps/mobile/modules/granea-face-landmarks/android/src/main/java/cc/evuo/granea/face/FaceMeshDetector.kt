package cc.evuo.granea.face

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.facelandmarker.FaceLandmarker
import java.io.Closeable
import java.nio.ByteBuffer

private const val MODEL = "face_landmarker.task"
private const val MAX_EDGE = 2048
private const val MAX_FACES = 4

/** Runs MediaPipe Face Landmarker on the CPU with the model bundled in the app's assets. */
internal class FaceMeshDetector(context: Context) : Closeable {
  private val landmarker: FaceLandmarker

  init {
    check(android.os.Process.isIsolated()) { "MediaPipe requires an isolated process" }
    // Reading the asset into memory works whether or not the build compressed it inside the APK.
    val bytes = context.assets.open(MODEL).use { it.readBytes() }
    val model = ByteBuffer.allocateDirect(bytes.size).put(bytes)
    model.rewind()
    landmarker = FaceLandmarker.createFromOptions(
      context,
      FaceLandmarker.FaceLandmarkerOptions.builder()
        .setBaseOptions(BaseOptions.builder().setModelAssetBuffer(model).build())
        .setRunningMode(RunningMode.IMAGE)
        .setNumFaces(MAX_FACES)
        .build()
    )
  }

  @Synchronized
  fun detect(fd: java.io.FileDescriptor): List<Map<String, Any>> {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFileDescriptor(fd, null, bounds)
    require(bounds.outWidth > 0 && bounds.outHeight > 0)
    var sample = 1
    while (maxOf(bounds.outWidth, bounds.outHeight) / sample > MAX_EDGE) sample *= 2
    // The file is decoded as stored, without EXIF rotation, so landmarks match how Skia draws it.
    val options = BitmapFactory.Options().apply {
      inSampleSize = sample
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    val bitmap = requireNotNull(BitmapFactory.decodeFileDescriptor(fd, null, options))
    try {
      return landmarker.detect(BitmapImageBuilder(bitmap).build()).faceLandmarks().map(FaceMesh::describe)
    } finally {
      bitmap.recycle()
    }
  }

  override fun close() = landmarker.close()
}
