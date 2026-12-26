package cc.evuo.granea.incoming

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.Promise
import java.io.File
import java.util.UUID
import kotlin.concurrent.thread
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class GraneaIncomingModule : Module() {
  private var picker: Promise? = null
  private val notify: () -> Unit = { sendEvent("onChange") }

  override fun definition() = ModuleDefinition {
    Name("GraneaIncoming")
    Events("onChange")
    AsyncFunction("pickPhotos") { promise: Promise ->
      val activity = appContext.throwingActivity
      val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
        setPackage("com.google.android.apps.photos")
        type = "image/*"
        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
      }
      try {
        activity.startActivityForResult(intent, PICK_PHOTOS)
        picker = promise
      } catch (_: ActivityNotFoundException) {
        promise.resolve(null)
      }
    }
    OnActivityResult { activity, (code, result, intent) ->
      if (code != PICK_PHOTOS) return@OnActivityResult
      val promise = picker ?: return@OnActivityResult
      picker = null
      if (result != Activity.RESULT_OK || intent == null) {
        promise.resolve(emptyList<String>())
        return@OnActivityResult
      }
      val clip = intent.clipData
      val uris = if (clip == null) listOfNotNull(intent.data)
        else (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri }
      val context = activity.applicationContext
      thread(name = "granea-google-photos") {
        val folder = File(context.cacheDir, "ImagePicker")
        val copies = mutableListOf<File>()
        try {
          folder.mkdirs()
          val copier = PhotoCopier(context, folder)
          promise.resolve(uris.map { uri ->
            val id = UUID.randomUUID().toString()
            val photo = copier.copy(uri, id)
            val file = File(folder, id)
            copies.add(file)
            mapOf("uri" to Uri.fromFile(file).toString(), "name" to photo["name"])
          })
        } catch (error: Exception) {
          copies.forEach { it.delete() }
          promise.reject("ERR_GOOGLE_PHOTOS", "No se pudo abrir la imagen.", error)
        }
      }
    }
    OnStartObserving("onChange") { Incoming.observer = notify }
    OnStopObserving("onChange") { if (Incoming.observer === notify) Incoming.observer = null }
    Function("receiving") { Incoming.receiving }
    Function("take") { Incoming.take() }
  }
}

private const val PICK_PHOTOS = 5831
