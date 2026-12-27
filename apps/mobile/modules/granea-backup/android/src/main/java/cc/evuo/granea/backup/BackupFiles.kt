package cc.evuo.granea.backup

import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.NoSuchFileException
import java.nio.file.attribute.BasicFileAttributes
import java.nio.file.StandardCopyOption

/** File operations inside one folder. Every path is relative to it and checked. */
class BackupFiles(private val root: File) {
  fun file(path: String) = BackupArchive.resolve(root, path)

  /** Regular files below the given folders. Links are never followed. */
  fun list(folders: List<String>): List<ArchiveFile> {
    val found = mutableListOf<ArchiveFile>()
    fun visit(file: File, path: String, optional: Boolean = false) {
      val attributes = try {
        Files.readAttributes(file.toPath(), BasicFileAttributes::class.java, LinkOption.NOFOLLOW_LINKS)
      } catch (error: NoSuchFileException) {
        if (optional) return
        throw error
      }
      if (attributes.isDirectory) {
        val children = file.listFiles() ?: throw IOException("Could not list backup folder")
        children.sortedBy { it.name }.forEach { visit(it, path + "/" + it.name) }
      } else if (attributes.isRegularFile) found.add(ArchiveFile(path, attributes.size()))
    }
    for (folder in folders) visit(file(folder), folder, optional = true)
    return found
  }

  /**
   * Renames files on the same volume. Without `replace`, an existing destination is an error. With it, a missing
   * source means an earlier attempt already moved it, so an interrupted replacement can be repeated.
   */
  fun move(from: List<String>, to: List<String>, replace: Boolean) {
    require(from.size == to.size)
    for (index in from.indices) {
      val source = file(from[index])
      val target = file(to[index])
      if (replace && !source.exists()) continue
      target.parentFile?.mkdirs()
      if (!replace && target.exists()) throw BackupException("ERR_BACKUP_CHANGED", "The destination already exists")
      Files.move(source.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE)
    }
  }

  fun remove(paths: List<String>) {
    for (path in paths) {
      val file = file(path)
      if (file.exists() && !file.deleteRecursively()) throw BackupException("ERR_BACKUP_WRITE", "Could not delete a file")
    }
  }

  fun identical(first: String, second: String): Boolean {
    val a = file(first)
    val b = file(second)
    if (!a.isFile || !b.isFile || a.length() != b.length()) return false
    val left = ByteArray(64 * 1024)
    val right = ByteArray(left.size)
    a.inputStream().use { one ->
      b.inputStream().use { two ->
        while (true) {
          val count = fill(one, left)
          if (count != fill(two, right)) return false
          if (count == 0) return true
          for (index in 0 until count) if (left[index] != right[index]) return false
        }
      }
    }
  }

  private fun fill(input: java.io.InputStream, buffer: ByteArray): Int {
    var offset = 0
    while (offset < buffer.size) {
      val count = input.read(buffer, offset, buffer.size - offset)
      if (count < 0) break
      offset += count
    }
    return offset
  }
}
