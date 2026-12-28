package cc.evuo.granea.backup

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.nio.file.Files
import java.util.zip.CRC32
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipOutputStream
import kotlin.random.Random

private var checks = 0
private fun check(name: String, condition: Boolean) {
  checks++
  if (!condition) throw AssertionError(name)
}
private fun code(run: () -> Unit) = try { run(); null } catch (error: BackupException) { error.code }
private fun fails(name: String, expected: String, run: () -> Unit) {
  val actual = code(run)
  check("$name: $actual", actual == expected)
}

private val temp = Files.createTempDirectory("granea-backup-check").toFile()
private var folders = 0
private fun fresh() = File(temp, "d" + folders++).apply { mkdirs() }

private fun files(root: File) = root.walkTopDown().filter { it.isFile }.map { ArchiveFile(it.relativeTo(root).path, it.length()) }
  .sortedWith(compareBy({ it.path != BackupArchive.manifestName }, { it.path })).toList()
private fun pack(root: File, output: OutputStream) = files(root).also { list ->
  BackupArchive.write(output, list.map { it to File(root, it.path) }, Cancellation()) {}
}
private fun rest(list: List<ArchiveFile>) = list.filter { it.path != BackupArchive.manifestName }
private fun unpack(bytes: ByteArray, expected: List<ArchiveFile>, cancellation: Cancellation = Cancellation(), root: File = fresh()) =
  BackupArchive.extract(ByteArrayInputStream(bytes), root, expected, cancellation) {}

/** A ZIP built entry by entry, to try things the writer never does. */
private fun zip(vararg entries: Pair<String, ByteArray>, method: Int = ZipEntry.STORED) = ByteArrayOutputStream().also { output ->
  ZipOutputStream(output).use { zip ->
    for ((name, bytes) in entries) {
      zip.putNextEntry(ZipEntry(name).also {
        it.method = method
        if (method == ZipEntry.STORED) { it.size = bytes.size.toLong(); it.crc = CRC32().apply { update(bytes) }.value }
      })
      zip.write(bytes)
      zip.closeEntry()
    }
  }
}.toByteArray()

/** Repeats the archive header by header without keeping it, to prove that size does not matter. */
private class Counting : OutputStream() {
  var count = 0L
  override fun write(value: Int) { count++ }
  override fun write(bytes: ByteArray, offset: Int, length: Int) { count += length }
}

private fun roundTrip() {
  val root = fresh()
  File(root, "manifest.json").writeText("{\"name\":\"año\"}")
  File(root, "library.json").writeText("{}")
  File(root, "granea-photos/recipes").mkdirs()
  File(root, "granea-photos/a.jpg").writeBytes(Random(1).nextBytes(700_001))
  File(root, "granea-photos/recipes/empty.jpg").writeBytes(ByteArray(0))
  val output = ByteArrayOutputStream()
  val list = pack(root, output)
  val bytes = output.toByteArray()
  check("manifest", BackupArchive.readManifest(ByteArrayInputStream(bytes)) == "{\"name\":\"año\"}")
  val restored = fresh()
  unpack(bytes, rest(list), root = restored)
  for (file in rest(list)) check(file.path, File(root, file.path).readBytes().contentEquals(File(restored, file.path).readBytes()))
  val saved = File(fresh(), "a.zip").apply { writeBytes(bytes) }
  ZipFile(saved).use { check("ordinary ZIP tools can open it", it.size() == list.size) }

  for (length in listOf(0, 3, 40, bytes.size / 2, bytes.size - 400)) {
    check("cut at $length", code { unpack(bytes.copyOf(length), rest(list)) } == "ERR_BACKUP_DAMAGED")
  }
  val flipped = bytes.copyOf().also { it[bytes.size / 2] = (it[bytes.size / 2] + 1).toByte() }
  fails("changed byte", "ERR_BACKUP_DAMAGED") { unpack(flipped, rest(list)) }
  fails("size lie", "ERR_BACKUP_DAMAGED") { unpack(bytes, rest(list).map { it.copy(size = it.size + 1) }) }
  fails("missing entry", "ERR_BACKUP_DAMAGED") { unpack(bytes, rest(list) + ArchiveFile("granea-photos/z.jpg", 1)) }
  fails("unlisted entry", "ERR_BACKUP_DAMAGED") { unpack(bytes, rest(list).dropLast(1)) }
  fails("cancelled", "ERR_BACKUP_CANCELLED") { unpack(bytes, rest(list), Cancellation().apply { request() }) }
  val late = Cancellation().apply { request(); reset(); check() }
  fails("cancelled halfway", "ERR_BACKUP_CANCELLED") {
    BackupArchive.write(Counting(), list.map { it to File(root, it.path) }, late) { late.request() }
  }
  fails("file changed", "ERR_BACKUP_CHANGED") {
    BackupArchive.write(Counting(), list.map { it.copy(size = it.size + 1) to File(root, it.path) }, Cancellation()) {}
  }
  fails("file deleted", "ERR_BACKUP_CHANGED") {
    BackupArchive.write(Counting(), listOf(ArchiveFile("x", 1) to File(root, "x")), Cancellation()) {}
  }
}

private fun hostile() {
  val manifest = "manifest.json" to "{}".toByteArray()
  val one = ByteArray(1)
  for (path in listOf("../evil", "granea-photos/../../evil", "/etc/evil", "a//b", "a/./b", "a/", "", ".hidden", "a\\b", "a\u0000b", "C:evil", "a/" + "x".repeat(201))) {
    check("unsafe $path", !BackupArchive.safePath(path))
    if (path.isNotEmpty()) fails("extract $path", "ERR_BACKUP_DAMAGED") { unpack(zip(manifest, path to one), listOf(ArchiveFile(path, 1))) }
  }
  check("nothing escaped", temp.walkTopDown().none { it.name == "evil" })
  fails("compressed", "ERR_BACKUP_DAMAGED") { unpack(zip(manifest, "a" to one, method = ZipEntry.DEFLATED), listOf(ArchiveFile("a", 1))) }
  fails("folder in the way", "ERR_BACKUP_DAMAGED") {
    val blocked = fresh()
    check("created folder", File(blocked, "a").mkdir())
    unpack(zip(manifest, "a" to one), listOf(ArchiveFile("a", 1)), root = blocked)
  }
  for (bytes in listOf(ByteArray(0), "not a zip".toByteArray(), zip("photo.jpg" to one), zip(manifest, method = ZipEntry.DEFLATED))) {
    fails("format", "ERR_BACKUP_FORMAT") { BackupArchive.readManifest(ByteArrayInputStream(bytes)) }
  }
  val root = fresh()
  File(root, "a").writeText("old")
  fails("never overwrites", "ERR_BACKUP_DAMAGED") { unpack(zip(manifest, "a" to one), listOf(ArchiveFile("a", 1)), root = root) }
  check("kept", File(root, "a").readText() == "old")
}

private fun moving() {
  val root = fresh()
  val files = BackupFiles(root)
  fun put(path: String, text: String) = File(root, path).apply { parentFile.mkdirs() }.writeText(text)
  put("staging/a", "new"); put("photos/b", "old"); put("photos/c", "new")
  Files.createSymbolicLink(File(root, "photos/link").toPath(), File(root, "photos/b").toPath())
  Files.createSymbolicLink(File(root, "photos/loop").toPath(), root.toPath())
  check("list skips links", files.list(listOf("photos", "missing")).map { it.path } == listOf("photos/b", "photos/c"))
  check("a failed inventory is not an empty folder", runCatching { files.list(listOf("photos/b/child")) }.isFailure)
  check("identical", files.identical("staging/a", "photos/c") && !files.identical("staging/a", "photos/b") && !files.identical("staging/a", "photos/x"))
  fails("keeps the destination", "ERR_BACKUP_CHANGED") { files.move(listOf("staging/a"), listOf("photos/b"), false) }
  check("untouched", File(root, "photos/b").readText() == "old")
  files.move(listOf("staging/a"), listOf("other/deep/a"), false)
  check("moved", File(root, "other/deep/a").readText() == "new" && !File(root, "staging/a").exists())
  repeat(2) { files.move(listOf("other/deep/a"), listOf("photos/b"), true) }
  check("replaced", File(root, "photos/b").readText() == "new")
  files.remove(listOf("photos/b", "photos/b", "other"))
  check("removed", !File(root, "photos/b").exists() && !File(root, "other").exists())
  fails("outside", "ERR_BACKUP_DAMAGED") { files.remove(listOf("../x")) }
  fails("through a link", "ERR_BACKUP_DAMAGED") {
    Files.createSymbolicLink(File(root, "out").toPath(), temp.parentFile.toPath())
    files.remove(listOf("out/x"))
  }
}

/** Over 4 GB and 65,535 files, so the archive needs ZIP64. Runs with a heap much smaller than either. */
private fun large() {
  val root = fresh()
  val big = File(root, "big").apply { java.io.RandomAccessFile(this, "rw").use { it.setLength(900L * 1024 * 1024) } }
  val small = File(root, "small").apply { writeText("x") }
  val manifest = File(root, "manifest.json").apply { writeText("{}") }
  val list = listOf(ArchiveFile("manifest.json", 2) to manifest) +
    (0 until 5).map { ArchiveFile("big/$it", big.length()) to big } + (0 until 66_000).map { ArchiveFile("small/$it", 1) to small }
  val input = java.io.PipedInputStream(1024 * 1024)
  val output = java.io.PipedOutputStream(input)
  val count = Counting()
  var failure: Throwable? = null
  val writer = Thread {
    try { output.use { BackupArchive.write(it, list, Cancellation()) {} } } catch (error: Throwable) { failure = error }
  }.apply { start() }
  drain(input, list.size, count)
  writer.join()
  failure?.let { throw it }
  check("large archive", count.count == list.sumOf { it.first.size })
}
private fun drain(input: InputStream, expected: Int, count: Counting) {
  val zip = java.util.zip.ZipInputStream(input)
  var entries = 0
  while (true) {
    zip.nextEntry ?: break
    entries++
    zip.copyTo(count, 256 * 1024)
  }
  while (input.read(ByteArray(8192)) >= 0) Unit
  check("large archive entries", entries == expected)
}

fun main(args: Array<String>) {
  when (args.firstOrNull()) {
    // Used by check-interop.sh to exchange archives with the Swift side.
    "pack" -> File(args[2]).outputStream().use { pack(File(args[1]), it) }
    "unpack" -> {
      val list = rest(files(File(args[3])))
      File(args[2]).mkdirs()
      File(args[1]).inputStream().use { BackupArchive.extract(it, File(args[2]), list, Cancellation()) {} }
    }
    else -> try {
      roundTrip(); hostile(); moving(); large()
      println("Backup archive: $checks checks passed")
    } finally { temp.deleteRecursively() }
  }
}
