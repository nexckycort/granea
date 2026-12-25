package cc.evuo.granea.widget

import android.appwidget.AppWidgetManager
import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class GraneaWidgetModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
  private val notify: () -> Unit = { sendEvent("onChange") }

  override fun definition() = ModuleDefinition {
    Name("GraneaWidget")
    Events("onChange")
    OnStartObserving("onChange") { WidgetStore.observer = notify }
    OnStopObserving("onChange") { if (WidgetStore.observer === notify) WidgetStore.observer = null }

    AsyncFunction("isInstalled") { PhotoWidget.installed(context) }
    AsyncFunction("read") { WidgetStore.read(context)?.let(WidgetStore::describe) }
    AsyncFunction("publish") { manifest: String, names: List<String>, uris: List<String> ->
      WidgetStore.publish(context, manifest, names, uris).also { if (it) PhotoWidget.refresh(context) }
    }
    AsyncFunction("clear") { WidgetStore.clear(context) }

    Function("canPin") { AppWidgetManager.getInstance(context)?.isRequestPinAppWidgetSupported == true }
    Function("pin") {
      AppWidgetManager.getInstance(context)?.requestPinAppWidget(PhotoWidget.component(context), null, null) == true
    }
  }
}
