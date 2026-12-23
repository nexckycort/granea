package cc.evuo.granea.incoming

import android.content.ContentResolver
import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.OpenableColumns
import java.io.File
import java.io.IOException

/** `code` matches `Failure` in `src/import/incoming.ts`. */
internal class CopyFailure(val code: String) : IOException(code)

internal class PhotoCopier(private val context: Context, private val folder: File) {
  /** Copies one photo into [folder] under a name of our own, since names from other apps cannot be trusted. */
  fun copy(uri: Uri, id: String): Map<String, String> {
    requireForeign(uri)
    val target = File(folder, id)
    try {
      write(uri, target)
      requirePixels(target)
      return mapOf("id" to id, "name" to displayName(uri))
    } catch (error: Throwable) {
      target.delete()
      throw error
    }
  }

  /**
   * Only content providers of other apps are read. A `file://` URI, or one served by our own providers,
   * could make Granea open its private files on behalf of the sender.
   */
  private fun requireForeign(uri: Uri) {
    val authority = uri.authority?.substringAfterLast('@')
    if (uri.scheme != ContentResolver.SCHEME_CONTENT || authority.isNullOrEmpty()) throw CopyFailure("blocked")
    val provider = context.packageManager.resolveContentProvider(authority, 0)
    if (provider?.packageName == context.packageName) throw CopyFailure("blocked")
  }

  private fun write(uri: Uri, target: File) {
    val input = context.contentResolver.openInputStream(uri) ?: throw CopyFailure("unreadable")
    input.use {
      target.outputStream().use { output ->
        val buffer = ByteArray(1 shl 16)
        var total = 0L
        while (true) {
          if (folder.usableSpace < MIN_FREE_BYTES) throw CopyFailure("space")
          val count = input.read(buffer)
          if (count < 0) break
          total += count
          if (total > MAX_BYTES) throw CopyFailure("large")
          output.write(buffer, 0, count)
        }
      }
    }
  }

  /** Reads only the header. Formats Android does not know report no size and are judged later. */
  private fun requirePixels(file: File) {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, bounds)
    if (bounds.outWidth.toLong() * bounds.outHeight > MAX_PIXELS) throw CopyFailure("pixels")
  }

  private fun displayName(uri: Uri): String = try {
    context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
      ?.use { if (it.moveToFirst()) it.getString(0) else null }.orEmpty().take(255)
  } catch (_: Exception) {
    ""
  }

  companion object {
    const val MAX_BYTES = 256L * 1024 * 1024
    const val MIN_FREE_BYTES = 256L * 1024 * 1024
    /** Same limit as `maxImportPixels` in `src/library/storage.ts`. */
    const val MAX_PIXELS = 150_000_000L
  }
}
