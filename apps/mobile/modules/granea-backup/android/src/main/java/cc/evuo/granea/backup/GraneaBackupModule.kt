package cc.evuo.granea.backup

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.view.WindowManager
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException

private const val CREATE_CODE = 4811
private const val OPEN_CODE = 4812

class GraneaBackupModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val files get() = BackupFiles(context.filesDir)
  /** Files made for one backup, such as its manifest, wait here. Their paths have no folder. */
  private val generated get() = BackupFiles(File(context.cacheDir, "granea-backup"))
  private val cancellation = Cancellation()
  private var picking: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("GraneaBackup")
    Events("onProgress")

    AsyncFunction("chooseDestination") { name: String, promise: Promise ->
      pick(CREATE_CODE, promise, Intent(Intent.ACTION_CREATE_DOCUMENT)
        .addCategory(Intent.CATEGORY_OPENABLE)
        .setType("application/octet-stream")
        .putExtra(Intent.EXTRA_TITLE, name))
    }
    AsyncFunction("chooseArchive") { promise: Promise ->
      pick(OPEN_CODE, promise, Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"))
    }
    OnActivityResult { _, (requestCode, resultCode, intent) ->
      if (requestCode == CREATE_CODE || requestCode == OPEN_CODE) {
        val promise = picking
        picking = null
        promise?.resolve(if (resultCode == Activity.RESULT_OK) intent?.data?.toString() else null)
      }
    }

    AsyncFunction("list") Coroutine { folders: List<String> ->
      work { files.list(folders).map { mapOf("path" to it.path, "size" to it.size.toDouble()) } }
    }
    AsyncFunction("move") Coroutine { from: List<String>, to: List<String>, replace: Boolean ->
      work { files.move(from, to, replace) }
    }
    AsyncFunction("remove") Coroutine { paths: List<String> -> work { files.remove(paths) } }
    AsyncFunction("identical") Coroutine { first: String, second: String -> work { files.identical(first, second) } }

    AsyncFunction("readManifest") Coroutine { archive: String ->
      work { open(archive).use(BackupArchive::readManifest) }
    }
    AsyncFunction("write") Coroutine { destination: String, paths: List<String>, sizes: List<Double> ->
      work {
        val uri = Uri.parse(destination)
        awake {
          try {
            val sources = expected(paths, sizes).map { it to (if ('/' in it.path) files else generated).file(it.path) }
            val output = context.contentResolver.openOutputStream(uri, "w") ?: throw IOException("Could not open the destination")
            output.use { BackupArchive.write(it, sources, cancellation, progress()) }
          } catch (error: Throwable) {
            discard(uri)
            throw error
          }
        }
      }
    }
    AsyncFunction("extract") Coroutine { archive: String, folder: String, paths: List<String>, sizes: List<Double> ->
      work {
        val root = files.file(folder)
        awake { open(archive).use { BackupArchive.extract(it, root, expected(paths, sizes), cancellation, progress()) } }
      }
    }
    /** Removes a document the user chose but that never received a complete backup. */
    AsyncFunction("discard") Coroutine { destination: String -> work { discard(Uri.parse(destination)) } }
    // Synchronous, so a request is never queued behind the work it stops.
    Function("cancel") { cancellation.request() }
    Function("begin") { cancellation.reset() }
  }

  private fun pick(code: Int, promise: Promise, intent: Intent) {
    if (picking != null) throw CodedException("ERR_BACKUP_BUSY", "A picker is already open", null)
    val activity = appContext.throwingActivity
    picking = promise
    try { activity.startActivityForResult(intent, code) } catch (error: Exception) {
      picking = null
      throw CodedException("ERR_BACKUP_PICKER", "No file picker is available", error)
    }
  }

  private fun open(archive: String) =
    context.contentResolver.openInputStream(Uri.parse(archive)) ?: throw IOException("Could not open the backup")

  private fun discard(uri: Uri) {
    try { DocumentsContract.deleteDocument(context.contentResolver, uri) } catch (_: Exception) {}
  }

  private fun expected(paths: List<String>, sizes: List<Double>): List<ArchiveFile> {
    require(paths.size == sizes.size)
    return paths.mapIndexed { index, path -> ArchiveFile(path, sizes[index].toLong()) }
  }

  /** At most ten events a second, however small the files are. */
  private fun progress(): (Long) -> Unit {
    var last = 0L
    return { bytes ->
      val now = System.nanoTime()
      if (now - last > 100_000_000) {
        last = now
        sendEvent("onProgress", mapOf("bytes" to bytes.toDouble()))
      }
    }
  }

  /** The system may stop the app soon after the screen turns off, so it stays on during a long copy. */
  private fun <T> awake(run: () -> T): T {
    fun keep(on: Boolean) {
      val activity = appContext.currentActivity ?: return
      activity.runOnUiThread {
        val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        if (on) activity.window.addFlags(flag) else activity.window.clearFlags(flag)
      }
    }
    keep(true)
    try { return run() } finally { keep(false) }
  }

  private suspend fun <T> work(run: () -> T): T = withContext(Dispatchers.IO) {
    try {
      run()
    } catch (error: BackupException) {
      throw CodedException(error.code, error.message, error)
    } catch (error: SecurityException) {
      throw CodedException("ERR_BACKUP_ACCESS", error.message, error)
    } catch (error: IOException) {
      val full = generateSequence<Throwable>(error) { it.cause }.any { it.message?.contains("ENOSPC") == true }
      throw CodedException(if (full) "ERR_BACKUP_SPACE" else "ERR_BACKUP_ACCESS", error.message, error)
    }
  }
}
