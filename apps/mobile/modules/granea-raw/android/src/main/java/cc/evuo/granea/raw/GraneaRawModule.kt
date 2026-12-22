package cc.evuo.granea.raw

import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.EOFException
import java.io.File
import java.io.RandomAccessFile
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Left free for the JPEG encoder and the rest of the app. */
private const val SPARE_MEMORY = 64_000_000L

class GraneaRawModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GraneaRaw")
    AsyncFunction("develop") Coroutine { inputUri: String, outputUri: String ->
      withContext(Dispatchers.Default) {
        try {
          develop(inputUri, outputUri)
        } catch (error: RawException) {
          throw CodedException(error.code, error.message, error)
        } catch (error: EOFException) {
          throw CodedException("ERR_RAW_DAMAGED", error.message, error)
        } catch (error: OutOfMemoryError) {
          throw CodedException("ERR_RAW_MEMORY", error.message, error)
        } catch (error: Exception) {
          throw CodedException("ERR_RAW_FAILED", error.message, error)
        }
      }
    }
  }

  /**
   * Develops a DNG from the cache into a new JPEG in the cache. The input is opened read-only.
   * Synchronized so two photos are never held in memory at once.
   */
  @Synchronized
  private fun develop(inputUri: String, outputUri: String): Map<String, Int> {
    val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    val root = context.cacheDir.canonicalPath + File.separator
    fun local(uri: String): File {
      val parsed = Uri.parse(uri)
      require(parsed.scheme == "file")
      val file = File(requireNotNull(parsed.path)).canonicalFile
      require(file.path.startsWith(root))
      return file
    }
    val input = local(inputUri)
    val output = local(outputUri)
    require(output.extension == "jpg")

    return RandomAccessFile(input, "r").use { file ->
      val image = DngImage(file)
      val placement = Orientation(image.orientation, image.crop.width, image.crop.height)
      requireMemory(context, image.crop.width.toLong() * image.crop.height * 4)
      val bitmap = Bitmap.createBitmap(placement.outputWidth, placement.outputHeight, Bitmap.Config.ARGB_8888)
      try {
        bitmap.setHasAlpha(false)
        image.develop { y, row ->
          if (placement.reversed) row.reverse()
          val line = placement.line(y)
          if (placement.swapped) bitmap.setPixels(row, 0, 1, line, 0, 1, row.size)
          else bitmap.setPixels(row, 0, row.size, 0, line, row.size, 1)
        }
        save(bitmap, output)
      } finally {
        bitmap.recycle()
      }
      mapOf("width" to placement.outputWidth, "height" to placement.outputHeight)
    }
  }

  private fun save(bitmap: Bitmap, output: File) {
    // Fails instead of replacing a file that already exists.
    check(output.createNewFile())
    try {
      output.outputStream().use { check(bitmap.compress(Bitmap.CompressFormat.JPEG, 95, it)) }
    } catch (error: Throwable) {
      output.delete()
      throw error
    }
  }

  /** Bitmaps live outside the Java heap, so running out of memory would close the app without an error. */
  private fun requireMemory(context: Context, bytes: Long) {
    val memory = ActivityManager.MemoryInfo()
    (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(memory)
    if (memory.lowMemory || memory.availMem - memory.threshold < bytes + SPARE_MEMORY) {
      throw RawException("ERR_RAW_MEMORY", "Not enough free memory")
    }
  }
}
