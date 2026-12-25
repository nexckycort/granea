package cc.evuo.granea.widget

import android.content.Context
import android.net.Uri
import android.util.AtomicFile
import java.io.File
import java.io.IOException
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

internal class WidgetPhoto(val id: String, val file: File)

internal class WidgetState(val language: String?, val photos: List<WidgetPhoto>)

/**
 * The small copies the widget shows, with a manifest that orders them. They can be rendered again from the library,
 * so they live in the folder Android leaves out of its backups, away from the folders Granea sweeps and backs up.
 */
internal object WidgetStore {
  private const val FOLDER = "granea-widget"
  private const val MANIFEST = "manifest.json"
  private const val MAX_PHOTOS = 12
  private val fileName = Regex("[0-9a-z]{1,60}\\.jpg")

  /** Told when a widget is placed while Granea is running, so it can fill it at once. */
  @Volatile
  var observer: (() -> Unit)? = null

  private fun folder(context: Context) = File(context.noBackupFilesDir, FOLDER)

  /** Null until Granea has written for the first time. Photos whose file is gone are left out. */
  @Synchronized
  fun read(context: Context): WidgetState? {
    val folder = folder(context)
    return try {
      parse(folder, AtomicFile(File(folder, MANIFEST)).readFully().toString(Charsets.UTF_8))
    } catch (_: IOException) {
      null
    } catch (_: JSONException) {
      null
    }
  }

  private fun parse(folder: File, text: String): WidgetState {
    val root = JSONObject(text)
    val photos = root.getJSONArray("photos")
    return WidgetState(
      root.optString("language").ifEmpty { null },
      (0 until minOf(photos.length(), MAX_PHOTOS)).mapNotNull { index ->
        val photo = photos.getJSONObject(index)
        val name = photo.getString("file")
        val file = File(folder, name)
        if (fileName.matches(name) && file.isFile) WidgetPhoto(photo.getString("id"), file) else null
      },
    )
  }

  fun describe(state: WidgetState): String = JSONObject()
    .put("language", state.language ?: "")
    .put("photos", JSONArray(state.photos.map { JSONObject().put("id", it.id).put("file", it.file.name) }))
    .toString()

  /**
   * Moves the new files in, then swaps the manifest, then deletes what it no longer names. A reader finds
   * either the old set or the new one. Returns false when the last widget was removed in the meantime.
   */
  @Synchronized
  fun publish(context: Context, manifest: String, names: List<String>, uris: List<String>): Boolean {
    val sources = uris.map { cacheFile(context, it) }
    try {
      if (!PhotoWidget.installed(context)) {
        clear(context)
        return false
      }
      require(names.size == sources.size && names.all(fileName::matches)) { "Invalid widget files" }
      val folder = folder(context)
      if (!folder.isDirectory && !folder.mkdirs()) throw IOException("Could not create the widget folder")
      for ((name, source) in names.zip(sources)) {
        val target = File(folder, name)
        if (!source.renameTo(target)) source.copyTo(target, overwrite = true)
      }
      val state = parse(folder, manifest)
      write(File(folder, MANIFEST), describe(state))
      val kept = state.photos.mapTo(mutableSetOf(MANIFEST)) { it.file.name }
      folder.listFiles()?.forEach { if (it.name !in kept) it.delete() }
      return true
    } finally {
      sources.forEach { it.delete() }
    }
  }

  @Synchronized
  fun clear(context: Context) {
    folder(context).deleteRecursively()
  }

  private fun write(file: File, text: String) {
    val atomic = AtomicFile(file)
    val output = atomic.startWrite()
    try {
      output.write(text.toByteArray())
      atomic.finishWrite(output)
    } catch (error: IOException) {
      atomic.failWrite(output)
      throw error
    }
  }

  /** Moving a file deletes it from where it was, so only renders waiting in the cache are accepted. */
  private fun cacheFile(context: Context, uri: String): File {
    val file = File(requireNotNull(Uri.parse(uri).path)).canonicalFile
    require(file.startsWith(context.cacheDir.canonicalFile)) { "Widget files must come from the cache" }
    return file
  }
}
