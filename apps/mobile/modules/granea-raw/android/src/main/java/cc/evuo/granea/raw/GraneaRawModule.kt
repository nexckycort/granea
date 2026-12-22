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
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.EOFException
import java.io.File
import java.lang.ref.SoftReference
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Left free for the JPEG encoder and the rest of the app. */
private const val SPARE_MEMORY = 64_000_000L

/** Folder of the document directory where `src/raw/raw-files.ts` keeps the negatives. */
private const val NEGATIVES = "granea-raw"

/** Mirrors `DevelopOptions` in `src/raw/raw-module.ts`. Without a temperature the camera's white balance applies. */
class DevelopOptions : Record {
  @Field val exposure: Double = 0.0
  @Field val temperature: Double? = null
  @Field val tint: Double = 0.0
  @Field val maxSide: Int = 0
}

class GraneaRawModule : Module() {
  /** The negative being adjusted. The system can reclaim it when memory runs low. */
  private var cached: Pair<String, SoftReference<DngPreview>>? = null

  override fun definition() = ModuleDefinition {
    Name("GraneaRaw")
    AsyncFunction("develop") Coroutine { inputUri: String, outputUri: String, options: DevelopOptions ->
      withContext(Dispatchers.Default) {
        try {
          develop(inputUri, outputUri, options)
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
   * Develops a DNG from the cache or the private negatives into a new JPEG in the cache. The input is
   * opened read-only.
   * Synchronized so two photos are never held in memory at once.
   */
  @Synchronized
  private fun develop(inputUri: String, outputUri: String, options: DevelopOptions): Map<String, Any> {
    val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    val cache = context.cacheDir
    fun local(uri: String, vararg roots: File): File {
      val parsed = Uri.parse(uri)
      require(parsed.scheme == "file")
      val file = File(requireNotNull(parsed.path)).canonicalFile
      require(roots.any { file.path.startsWith(it.canonicalPath + File.separator) })
      return file
    }
    val input = local(inputUri, cache, File(context.filesDir, NEGATIVES))
    val output = local(outputUri, cache)
    require(output.extension == "jpg")

    val stops = options.exposure.coerceIn(-5.0, 5.0)
    val balance = options.temperature?.let { Balance(it, options.tint) }
    if (options.maxSide > 0) {
      val preview = preview(context, input, options.maxSide.coerceIn(64, 4096))
      return print(context, output, preview.width, preview.height, preview.orientation, preview.recorded.light) {
        preview.develop(preview.recipe(stops, balance), it)
      }
    }
    return withSensor(input, availableMemory(context)) { image ->
      print(context, output, image.crop.width, image.crop.height, image.orientation, image.recorded.light) {
        image.develop(image.recipe(stops, balance), it)
      }
    }
  }

  private fun preview(context: Context, input: File, maxSide: Int): DngPreview {
    val key = "${input.path}:${input.length()}:${input.lastModified()}:$maxSide"
    cached?.takeIf { it.first == key }?.second?.get()?.let { return it }
    cached = null
    requireMemory(context, maxSide.toLong() * maxSide * 12)
    // Every sensor row is read here, so nothing uses the file once it closes.
    return withSensor(input, availableMemory(context)) { DngPreview(it, maxSide) }.also { cached = key to SoftReference(it) }
  }

  /** Writes the rows [develop] produces upright into a new JPEG. */
  private fun print(
    context: Context, output: File, width: Int, height: Int, orientation: Int, light: Balance,
    develop: ((Int, IntArray) -> Unit) -> Unit
  ): Map<String, Any> {
    val placement = Orientation(orientation, width, height)
    requireMemory(context, width.toLong() * height * 4)
    val bitmap = Bitmap.createBitmap(placement.outputWidth, placement.outputHeight, Bitmap.Config.ARGB_8888)
    try {
      bitmap.setHasAlpha(false)
      develop { y, row ->
        if (placement.reversed) row.reverse()
        val line = placement.line(y)
        if (placement.swapped) bitmap.setPixels(row, 0, 1, line, 0, 1, row.size)
        else bitmap.setPixels(row, 0, row.size, 0, line, row.size, 1)
      }
      save(bitmap, output)
    } finally {
      bitmap.recycle()
    }
    return mapOf(
      "width" to placement.outputWidth, "height" to placement.outputHeight,
      "temperature" to light.kelvin, "tint" to light.tint
    )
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
  private fun availableMemory(context: Context): Long {
    val memory = ActivityManager.MemoryInfo()
    (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(memory)
    return if (memory.lowMemory) 0L else memory.availMem - memory.threshold - SPARE_MEMORY
  }

  private fun requireMemory(context: Context, bytes: Long) {
    if (availableMemory(context) < bytes) {
      throw RawException("ERR_RAW_MEMORY", "Not enough free memory")
    }
  }
}
