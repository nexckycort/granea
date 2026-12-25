package cc.evuo.granea.encoder

import android.app.ActivityManager
import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.Gainmap
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.typedarray.Uint8Array
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class GraneaPhotoEncoderModule : Module() {
  /** The array keeps the memory behind the pixels alive until `unload`. */
  private var loaded: Pair<Uint8Array, Pixels>? = null

  /** Values of the last gain map read. Its pixels are transformed in JavaScript. A Gainmap, from Android 14 on. */
  private var gainMap: Any? = null

  override fun definition() = ModuleDefinition {
    Name("GraneaPhotoEncoder")

    Function("supportsHeif") { HeifFile.supported }

    Function("supportsGainMap") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE }

    Function("totalMemory") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val memory = ActivityManager.MemoryInfo()
      (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(memory)
      memory.totalMem.toDouble()
    }

    // Runs on the JavaScript thread, the only one that may ask the engine for the buffer of the array.
    Function("load") { pixels: Uint8Array, width: Int, height: Int ->
      loaded = pixels to Pixels(pixels.toDirectBuffer(), width, height)
    }

    // Also on the JavaScript thread. Waiting for the Java garbage collector would keep up to 260 MB per photo.
    Function("unload") {
      loaded?.first?.rawArray?.getHybridDataForJNIDeallocator()?.resetNative()
      loaded = null
      gainMap = null
    }

    AsyncFunction("writeHeif") Coroutine { outputUri: String, quality: Int ->
      encoding {
        val pixels = checkNotNull(loaded).second
        val output = newFile(outputUri, "heic")
        writing(output) {
          HeifFile.write(pixels, output, quality.coerceIn(1, 100))
          // Some encoders finish without an error and leave a file that does not open.
          val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
          BitmapFactory.decodeFile(output.path, bounds)
          check(bounds.outWidth == pixels.width && bounds.outHeight == pixels.height)
        }
      }
    }

    AsyncFunction("extractGainMap") Coroutine { photoUri: String, outputUri: String ->
      encoding {
        gainMap = null
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
          val output = newFile(outputUri, "png")
          gainMap = writing(output) { HdrJpeg.extract(local(photoUri), output) }
        }
        gainMap != null
      }
    }

    AsyncFunction("writeHdrJpeg") Coroutine { outputUri: String, quality: Int, gainMapUri: String ->
      encoding {
        val pixels = checkNotNull(loaded).second
        val values = gainMap
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE && values is Gainmap) {
          val output = newFile(outputUri, "jpg")
          writing(output) { HdrJpeg.write(pixels, output, quality.coerceIn(1, 100), values, local(gainMapUri)) }
        } else {
          false
        }
      }
    }
  }

  private suspend fun <T> encoding(work: () -> T): T = withContext(Dispatchers.Default) {
    try {
      work()
    } catch (error: OutOfMemoryError) {
      throw CodedException("ERR_ENCODER_MEMORY", error.message, error)
    } catch (error: Exception) {
      throw CodedException("ERR_ENCODER_FAILED", error.message, error)
    }
  }

  private fun <T> writing(output: File, write: () -> T): T = try {
    write()
  } catch (error: Throwable) {
    output.delete()
    throw error
  }

  private fun local(uri: String): File {
    val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    val parsed = Uri.parse(uri)
    require(parsed.scheme == "file")
    val file = File(requireNotNull(parsed.path)).canonicalFile
    require(listOf(context.cacheDir, context.filesDir).any { file.path.startsWith(it.canonicalPath + File.separator) })
    return file
  }

  private fun newFile(uri: String, extension: String): File {
    val file = local(uri)
    require(!file.exists() && file.extension == extension)
    return file
  }
}
