package cc.evuo.granea.face

import android.app.Service
import android.content.Intent
import android.os.ParcelFileDescriptor

/** Only this isolated process loads the native MediaPipe library. */
class FaceScanService : Service() {
  private var detector: FaceMeshDetector? = null

  private val binder = object : IFaceScan.Stub() {
    override fun detect(preview: ParcelFileDescriptor): List<Map<String, Any>> = preview.use {
      synchronized(this@FaceScanService) {
        val scanner = detector ?: FaceMeshDetector(applicationContext).also { detector = it }
        scanner.detect(it.fileDescriptor)
      }
    }
  }

  override fun onBind(intent: Intent): android.os.IBinder = binder

  @Synchronized
  override fun onDestroy() {
    detector?.close()
    detector = null
    super.onDestroy()
  }
}
