package cc.evuo.granea.shutter

import android.content.Context
import android.view.KeyEvent
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityHandler

/** Expo finds this class by its file name and gives it the keys of the activity. */
class GraneaVolumeShutterPackage : Package {
  override fun createReactActivityHandlers(activityContext: Context?): List<ReactActivityHandler> = listOf(VolumeKeys)
}

/** Keeps the volume keys from the system while a camera listens. Sheets and dialogs are other windows and get their own keys. */
internal object VolumeKeys : ReactActivityHandler {
  @Volatile
  var observer: (() -> Unit)? = null

  /** Keys that went down for the camera. They stay with it until released, or holding one while the photo opens would change the volume. */
  private val held = mutableSetOf<Int>()

  override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
    if (keyCode != KeyEvent.KEYCODE_VOLUME_UP && keyCode != KeyEvent.KEYCODE_VOLUME_DOWN) return false
    // Holding a key repeats it, and only the first press takes a photo.
    if (event != null && event.repeatCount > 0) return keyCode in held
    val press = observer
    if (press == null) {
      held -= keyCode
      return false
    }
    held += keyCode
    press()
    return true
  }

  override fun onKeyUp(keyCode: Int, event: KeyEvent?): Boolean = held.remove(keyCode)
}
