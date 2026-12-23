package cc.evuo.granea.incoming

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Parcelable

/** The photos another app asks Granea to open. Everything in the intent comes from outside and may be hostile. */
internal class ReceivedIntent(val uris: List<Uri>, val skipped: Int) {
  companion object {
    const val MAX_FILES = 100

    /** Returns null for intents that do not carry photos, such as the launcher or a `granea://` link. */
    fun parse(intent: Intent): ReceivedIntent? {
      val uris = when (intent.action) {
        Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE -> streams(intent)
        Intent.ACTION_VIEW, Intent.ACTION_EDIT -> listOfNotNull(intent.data).filter { it.scheme == "content" || it.scheme == "file" }
          .ifEmpty { return null }
        else -> return null
      }.distinct()
      return ReceivedIntent(uris.take(MAX_FILES), maxOf(0, uris.size - MAX_FILES))
    }

    private fun streams(intent: Intent): List<Uri> {
      val key = Intent.EXTRA_STREAM
      val extras = read { if (intent.action == Intent.ACTION_SEND) listOfNotNull(intent.stream<Uri>(key)) else intent.streams<Uri>(key) }
      if (!extras.isNullOrEmpty()) return extras
      return read { intent.clipData?.let { clip -> List(clip.itemCount) { clip.getItemAt(it).uri }.filterNotNull() } }.orEmpty()
    }

    /** Reading extras unparcels data written by the other app, which throws when it is malformed. */
    private fun <T> read(block: () -> T): T? = try { block() } catch (_: RuntimeException) { null }

    private inline fun <reified T : Parcelable> Intent.stream(key: String): T? =
      if (Build.VERSION.SDK_INT >= 33) getParcelableExtra(key, T::class.java)
      else @Suppress("DEPRECATION") (getParcelableExtra<Parcelable>(key) as? T)

    private inline fun <reified T : Parcelable> Intent.streams(key: String): List<T> =
      if (Build.VERSION.SDK_INT >= 33) getParcelableArrayListExtra(key, T::class.java).orEmpty()
      else @Suppress("DEPRECATION") getParcelableArrayListExtra<Parcelable>(key).orEmpty().filterIsInstance<T>()
  }
}
