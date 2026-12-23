package cc.evuo.granea.incoming

import android.content.Context
import android.content.Intent
import java.io.File
import java.util.UUID
import kotlin.concurrent.thread

/**
 * Copies photos as soon as their intent arrives, because the permission to read them ends with the
 * activity. The copies wait here until JavaScript takes them, which on a cold start is seconds later.
 */
internal object Incoming {
  /** Folder of the cache directory read by `src/import/incoming-files.ts`. */
  private const val FOLDER = "granea-incoming"

  private val arrivals = mutableListOf<Map<String, Any>>()
  private var copying = 0
  private var swept = false

  /** Told whenever photos start arriving or are ready. */
  @Volatile
  var observer: (() -> Unit)? = null

  /** Whether some photos are still being copied. */
  val receiving: Boolean
    @Synchronized get() = copying > 0

  /** Hands every finished arrival over once. */
  @Synchronized
  fun take(): List<Map<String, Any>> = arrivals.toList().also { arrivals.clear() }

  /** Copies left by a process that died belong to nobody. Runs before the first copy of this process. */
  @Synchronized
  fun sweep(context: Context) {
    if (swept) return
    swept = true
    File(context.cacheDir, FOLDER).listFiles()?.forEach { it.delete() }
  }

  /**
   * Returns whether the intent carried photos, even when they are ignored. [restored] says that the system
   * brought the activity back with the intent that first opened it. Those photos were already received.
   */
  fun accept(context: Context, intent: Intent, restored: Boolean): Boolean {
    val received = ReceivedIntent.parse(intent) ?: return false
    if (restored || intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return true
    synchronized(this) { copying++ }
    observer?.invoke()
    thread(name = "granea-incoming") {
      var arrival: Map<String, Any> = emptyMap()
      try {
        arrival = copy(context, received)
      } finally {
        synchronized(this) {
          copying--
          if (arrival.isNotEmpty()) arrivals += arrival
        }
        observer?.invoke()
      }
    }
    return true
  }

  private fun copy(context: Context, received: ReceivedIntent): Map<String, Any> {
    val folder = File(context.cacheDir, FOLDER)
    folder.mkdirs()
    val copier = PhotoCopier(context, folder)
    val files = mutableListOf<Map<String, String>>()
    val failures = mutableListOf<String>()
    if (received.uris.isEmpty()) failures += "unreadable"
    for (uri in received.uris) {
      try {
        files += copier.copy(uri, UUID.randomUUID().toString())
      } catch (error: CopyFailure) {
        failures += error.code
      } catch (_: Exception) {
        // The provider belongs to another app, so it can fail in any way: revoked access, a missing file, a crash.
        failures += "unreadable"
      }
    }
    return mapOf("files" to files, "failures" to failures, "skipped" to received.skipped)
  }
}
