package cc.evuo.granea.gif

import android.graphics.BitmapFactory
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class GraneaPhotoGifModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GraneaPhotoGif")
    AsyncFunction("encode") { frames: List<String>, outputUri: String, delayCentiseconds: Int ->
      val context = requireNotNull(appContext.reactContext)
      val cache = context.cacheDir.canonicalFile
      fun local(uri: String): File {
        val parsed = Uri.parse(uri)
        require(parsed.scheme == "file")
        val file = File(requireNotNull(parsed.path)).canonicalFile
        require(file.path.startsWith(cache.path + File.separator))
        return file
      }
      require(frames.size in 2..24 && delayCentiseconds in 2..200)
      val output = local(outputUri)
      require(!output.exists() && output.extension == "gif")
      val first = local(frames.first())
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(first.path, bounds)
      val width = bounds.outWidth
      val height = bounds.outHeight
      require(width in 1..640 && height in 1..640)
      try {
        output.outputStream().buffered().use { stream ->
          val writer = GifWriter(stream, width, height, delayCentiseconds)
          for (uri in frames) {
            val bitmap = requireNotNull(BitmapFactory.decodeFile(local(uri).path))
            try {
              require(bitmap.width == width && bitmap.height == height)
              writer.frame { y, row -> bitmap.getPixels(row, 0, width, 0, y, width, 1) }
            } finally {
              bitmap.recycle()
            }
          }
          writer.finish()
        }
      } catch (error: Exception) {
        output.delete()
        throw error
      }
      outputUri
    }
  }
}
