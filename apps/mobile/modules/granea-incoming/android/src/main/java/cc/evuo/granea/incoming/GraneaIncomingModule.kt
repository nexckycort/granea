package cc.evuo.granea.incoming

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class GraneaIncomingModule : Module() {
  private val notify: () -> Unit = { sendEvent("onChange") }

  override fun definition() = ModuleDefinition {
    Name("GraneaIncoming")
    Events("onChange")
    OnStartObserving("onChange") { Incoming.observer = notify }
    OnStopObserving("onChange") { if (Incoming.observer === notify) Incoming.observer = null }
    Function("receiving") { Incoming.receiving }
    Function("take") { Incoming.take() }
  }
}
