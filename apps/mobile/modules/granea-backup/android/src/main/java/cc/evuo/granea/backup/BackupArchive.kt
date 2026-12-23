package cc.evuo.granea.backup

import java.io.EOFException
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.util.zip.CRC32
import java.util.zip.ZipEntry
import java.util.zip.ZipException
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

/** The code reaches JavaScript, which decides what the user reads. */
class BackupException(val code: String, message: String, cause: Throwable? = null) : Exception(message, cause)

class Cancellation {
  @Volatile private var requested = false
  fun request() { requested = true }
  fun reset() { requested = false }
  fun check() { if (requested) throw BackupException("ERR_BACKUP_CANCELLED", "Cancelled") }
}

data class ArchiveFile(val path: String, val size: Long)

/**
 * Reads and writes backups as ZIP files without compression, front to back and one buffer at a time.
 * The manifest is the first entry, so it can be shown without reading the photos. The other entries follow
 * in the order of the manifest, and extraction rejects an archive that differs from it in any way.
 */
object BackupArchive {
  const val manifestName = "manifest.json"
  const val maxManifest = 32L * 1024 * 1024
  /** Local headers hold 32-bit sizes, which the iOS reader relies on. ZIP64 is only needed after the last file. */
  const val maxFile = 2L * 1024 * 1024 * 1024 - 1
  private const val bufferSize = 256 * 1024
  private val segment = Regex("[A-Za-z0-9_-][A-Za-z0-9._-]{0,199}")

  fun safePath(path: String) = path.length <= 512 && path.split('/').all(segment::matches)

  fun resolve(root: File, path: String): File {
    if (!safePath(path)) throw BackupException("ERR_BACKUP_DAMAGED", "Unsafe path")
    val file = File(root, path)
    if (!file.canonicalPath.startsWith(root.canonicalPath + File.separator)) {
      throw BackupException("ERR_BACKUP_DAMAGED", "Path leaves its folder")
    }
    return file
  }

  /** Each file is read twice: a stored entry needs its checksum before its bytes. The second read comes from the page cache. */
  fun write(output: OutputStream, files: List<Pair<ArchiveFile, File>>, cancellation: Cancellation, progress: (Long) -> Unit) {
    val buffer = ByteArray(bufferSize)
    var done = 0L
    val zip = ZipOutputStream(output.buffered(bufferSize))
    for ((expected, source) in files) {
      cancellation.check()
      if (!source.isFile || source.length() != expected.size || expected.size > maxFile) {
        throw BackupException("ERR_BACKUP_CHANGED", "A file changed while it was being copied")
      }
      val entry = ZipEntry(expected.path).apply {
        method = ZipEntry.STORED
        size = expected.size
        compressedSize = expected.size
        crc = checksum(source, buffer, cancellation)
        time = 1_600_000_000_000
      }
      try {
        zip.putNextEntry(entry)
        source.inputStream().use { input ->
          while (true) {
            cancellation.check()
            val count = input.read(buffer)
            if (count < 0) break
            zip.write(buffer, 0, count)
            done += count
            progress(done)
          }
        }
        zip.closeEntry()
      } catch (error: ZipException) {
        throw BackupException("ERR_BACKUP_CHANGED", "A file changed while it was being copied", error)
      }
    }
    zip.finish()
    zip.flush()
  }

  private fun checksum(file: File, buffer: ByteArray, cancellation: Cancellation): Long {
    val crc = CRC32()
    file.inputStream().use { input ->
      while (true) {
        cancellation.check()
        val count = input.read(buffer)
        if (count < 0) break
        crc.update(buffer, 0, count)
      }
    }
    return crc.value
  }

  fun readManifest(input: InputStream): String {
    val zip = ZipInputStream(input.buffered(bufferSize))
    val entry = try { zip.nextEntry } catch (error: IllegalArgumentException) { null } catch (error: ZipException) { null }
    if (entry == null || entry.name != manifestName || entry.method != ZipEntry.STORED || entry.size !in 1..maxManifest) {
      throw BackupException("ERR_BACKUP_FORMAT", "Not a Granea backup")
    }
    return damaged {
      val bytes = ByteArray(entry.size.toInt())
      var offset = 0
      while (offset < bytes.size) {
        val count = zip.read(bytes, offset, bytes.size - offset)
        if (count < 0) throw EOFException()
        offset += count
      }
      // Reading the end of the entry makes ZipInputStream compare the checksum.
      if (zip.read() != -1) throw ZipException("Entry is longer than declared")
      bytes.toString(Charsets.UTF_8)
    }
  }

  /** Extracts exactly the given files into an empty folder. `expected` leaves out the manifest. */
  fun extract(input: InputStream, root: File, expected: List<ArchiveFile>, cancellation: Cancellation, progress: (Long) -> Unit) = damaged {
    val zip = ZipInputStream(input.buffered(bufferSize))
    val buffer = ByteArray(bufferSize)
    var done = 0L
    val manifest = zip.nextEntry
    if (manifest?.name != manifestName || manifest.method != ZipEntry.STORED || manifest.size > maxManifest) {
      throw ZipException("Missing manifest")
    }
    for (file in expected) {
      cancellation.check()
      // ZipInputStream finishes the previous entry here and verifies its checksum.
      val entry = zip.nextEntry ?: throw EOFException()
      if (entry.name != file.path || entry.method != ZipEntry.STORED || entry.size != file.size || file.size > maxFile) {
        throw ZipException("Entry does not match the manifest")
      }
      val target = resolve(root, file.path)
      target.parentFile?.mkdirs()
      if (!target.createNewFile()) throw ZipException("Duplicate entry")
      var written = 0L
      target.outputStream().use { output ->
        while (true) {
          cancellation.check()
          val count = zip.read(buffer)
          if (count < 0) break
          written += count
          if (written > file.size) throw ZipException("Entry is longer than declared")
          output.write(buffer, 0, count)
          done += count
          progress(done)
        }
      }
      if (written != file.size) throw EOFException()
    }
    if (zip.nextEntry != null) throw ZipException("Entry missing from the manifest")
  }

  private inline fun <T> damaged(read: () -> T): T = try {
    read()
  } catch (error: ZipException) {
    throw BackupException("ERR_BACKUP_DAMAGED", "Damaged backup", error)
  } catch (error: EOFException) {
    throw BackupException("ERR_BACKUP_DAMAGED", "Incomplete backup", error)
  } catch (error: IllegalArgumentException) {
    // Entry names that are not valid UTF-8.
    throw BackupException("ERR_BACKUP_DAMAGED", "Damaged backup", error)
  }
}
