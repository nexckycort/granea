package cc.evuo.granea.face

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.nio.ByteBuffer

/** Decodes a photo as stored, without EXIF rotation, so results match how Skia draws it. */
internal fun decodeBounded(path: String, maxEdge: Int): Bitmap {
  val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
  BitmapFactory.decodeFile(path, bounds)
  require(bounds.outWidth > 0 && bounds.outHeight > 0)
  var sample = 1
  while (maxOf(bounds.outWidth, bounds.outHeight) / sample > maxEdge) sample *= 2
  val options = BitmapFactory.Options().apply {
    inSampleSize = sample
    inPreferredConfig = Bitmap.Config.ARGB_8888
  }
  return requireNotNull(BitmapFactory.decodeFile(path, options))
}

/** Reading the asset into memory works whether or not the build compressed it inside the APK. */
internal fun readModel(context: Context, name: String): ByteBuffer {
  val bytes = context.assets.open(name).use { it.readBytes() }
  return ByteBuffer.allocateDirect(bytes.size).put(bytes).apply { rewind() }
}
