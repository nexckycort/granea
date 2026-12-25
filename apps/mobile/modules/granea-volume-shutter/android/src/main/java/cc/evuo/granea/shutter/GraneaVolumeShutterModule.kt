package cc.evuo.granea.shutter

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class GraneaVolumeShutterModule : Module() {
  private val notify: () -> Unit = { sendEvent("onPress") }

  override fun definition() = ModuleDefinition {
    Name("GraneaVolumeShutter")
    Events("onPress")
    OnStartObserving("onPress") { VolumeKeys.observer = notify }
    OnStopObserving("onPress") { release() }
    OnDestroy { release() }
  }

  private fun release() {
    if (VolumeKeys.observer === notify) VolumeKeys.observer = null
  }
}
