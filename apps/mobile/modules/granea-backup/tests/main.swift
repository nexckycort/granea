import Foundation

// Checks BackupArchive.swift and BackupFiles.swift without Xcode. See ../check-swift.sh.
var checks = 0
func check(_ name: String, _ condition: Bool) {
  checks += 1
  if !condition {
    print("FAILED: " + name)
    exit(1)
  }
}
func fails(_ name: String, _ expected: String, _ run: () throws -> Void) {
  var code = "none"
  do { try run() } catch let error as BackupError { code = error.code } catch { code = "\(error)" }
  check("\(name): \(code)", code == expected)
}

let manager = FileManager.default
let temp = manager.temporaryDirectory.appendingPathComponent("granea-backup-check-" + UUID().uuidString)
var folders = 0
func fresh() throws -> URL {
  folders += 1
  let url = temp.appendingPathComponent("d\(folders)")
  try manager.createDirectory(at: url, withIntermediateDirectories: true)
  return url
}
func files(_ root: URL) throws -> [ArchiveFile] {
  let names = try manager.contentsOfDirectory(atPath: root.path).sorted { ($0 != "manifest.json" ? 1 : 0, $0) < ($1 != "manifest.json" ? 1 : 0, $1) }
  return try BackupFiles(root: root).list(names)
}
func pack(_ root: URL, _ archive: URL) throws -> [ArchiveFile] {
  let list = try files(root)
  try BackupArchive.write(to: archive, files: list.map { ($0, root.appendingPathComponent($0.path)) }, cancellation: Cancellation()) { _ in }
  return Array(list.dropFirst())
}
func unpack(_ archive: URL, _ list: [ArchiveFile], to root: URL? = nil, _ cancellation: Cancellation = Cancellation()) throws {
  try BackupArchive.extract(archive, to: root ?? fresh(), expected: list, cancellation: cancellation) { _ in }
}

func selfCheck() throws {
  let root = try fresh()
  try manager.createDirectory(at: root.appendingPathComponent("granea-photos/recipes"), withIntermediateDirectories: true)
  func put(_ path: String, _ data: Data) throws { try data.write(to: root.appendingPathComponent(path)) }
  try put("manifest.json", Data("{\"name\":\"año\"}".utf8))
  try put("granea-photos/a.jpg", Data((0..<700_001).map { UInt8(truncatingIfNeeded: $0 &* 31) }))
  try put("granea-photos/recipes/empty.jpg", Data())
  let archive = temp.appendingPathComponent("a.granea")
  let list = try pack(root, archive)
  check("manifest", try BackupArchive.readManifest(archive) == "{\"name\":\"año\"}")
  let restored = try fresh()
  try unpack(archive, list, to: restored)
  for file in list { check(file.path, manager.contentsEqual(atPath: root.appendingPathComponent(file.path).path, andPath: restored.appendingPathComponent(file.path).path)) }

  let bytes = try Data(contentsOf: archive)
  let broken = temp.appendingPathComponent("broken.granea")
  for length in [0, 3, 40, bytes.count / 2, bytes.count - 400] {
    try bytes.prefix(length).write(to: broken)
    fails("cut at \(length)", "ERR_BACKUP_DAMAGED") { try unpack(broken, list) }
  }
  var flipped = bytes
  flipped[bytes.count / 2] ^= 1
  try flipped.write(to: broken)
  fails("changed byte", "ERR_BACKUP_DAMAGED") { try unpack(broken, list) }
  fails("size lie", "ERR_BACKUP_DAMAGED") { try unpack(archive, list.map { ArchiveFile(path: $0.path, size: $0.size + 1) }) }
  fails("missing entry", "ERR_BACKUP_DAMAGED") { try unpack(archive, list + [ArchiveFile(path: "z", size: 1)]) }
  fails("unlisted entry", "ERR_BACKUP_DAMAGED") { try unpack(archive, Array(list.dropLast())) }
  fails("never overwrites", "ERR_BACKUP_DAMAGED") { try unpack(archive, list, to: restored) }
  let cancelled = Cancellation()
  cancelled.set(true)
  fails("cancelled", "ERR_BACKUP_CANCELLED") { try unpack(archive, list, cancelled) }
  try Data("not a zip".utf8).write(to: broken)
  fails("format", "ERR_BACKUP_FORMAT") { _ = try BackupArchive.readManifest(broken) }
  let photo = root.appendingPathComponent("granea-photos/a.jpg")
  fails("file changed", "ERR_BACKUP_CHANGED") {
    try BackupArchive.write(to: broken, files: [(ArchiveFile(path: "a", size: 1), photo)], cancellation: Cancellation()) { _ in }
  }
  for path in ["../evil", "a/../../evil", "/etc/evil", "a//b", "a/./b", "a/", "", ".hidden", "a\\b", "a\0b", "C:evil", "a/" + String(repeating: "x", count: 201)] {
    check("unsafe \(path)", !BackupArchive.safePath(path))
  }

  let store = BackupFiles(root: root)
  try manager.createSymbolicLink(at: root.appendingPathComponent("granea-photos/link"), withDestinationURL: photo)
  check("list skips links", try store.list(["granea-photos", "missing"]).map(\.path) == ["granea-photos/a.jpg", "granea-photos/recipes/empty.jpg"])
  check("a failed inventory is not an empty folder", (try? store.list(["granea-photos/a.jpg/child"])) == nil)
  try put("new", Data("new".utf8))
  try put("old", Data("old".utf8))
  check("identical", try !store.identical("new", "old") && store.identical("new", "new"))
  fails("keeps the destination", "ERR_BACKUP_CHANGED") { try store.move(from: ["new"], to: ["old"], replace: false) }
  try store.move(from: ["new"], to: ["deep/er/new"], replace: false)
  try store.move(from: ["deep/er/new"], to: ["old"], replace: true)
  try store.move(from: ["deep/er/new"], to: ["old"], replace: true)
  check("replaced", try String(contentsOf: root.appendingPathComponent("old"), encoding: .utf8) == "new")
  try store.remove(["old", "old", "deep"])
  check("removed", !manager.fileExists(atPath: root.appendingPathComponent("old").path))
  fails("outside", "ERR_BACKUP_DAMAGED") { try store.remove(["../x"]) }
}

/// Over 4 GB and 65,535 files, so the archive needs ZIP64. The output is checked by the Java and Python readers.
func large(_ archive: URL) throws {
  let root = try fresh()
  let big = root.appendingPathComponent("big"), small = root.appendingPathComponent("small"), manifest = root.appendingPathComponent("manifest.json")
  manager.createFile(atPath: big.path, contents: nil)
  let handle = try FileHandle(forWritingTo: big)
  try handle.truncate(atOffset: 900 * 1024 * 1024)
  try handle.close()
  try Data("x".utf8).write(to: small)
  try Data("{}".utf8).write(to: manifest)
  let list = (0..<5).map { (ArchiveFile(path: "big/\($0)", size: 900 * 1024 * 1024), big) } + (0..<66_000).map { (ArchiveFile(path: "small/\($0)", size: 1), small) }
  try BackupArchive.write(to: archive, files: [(ArchiveFile(path: "manifest.json", size: 2), manifest)] + list, cancellation: Cancellation()) { _ in }
}

let arguments = CommandLine.arguments
defer { try? manager.removeItem(at: temp) }
try manager.createDirectory(at: temp, withIntermediateDirectories: true)
if arguments.count > 1 {
  let first = URL(fileURLWithPath: arguments[2])
  switch arguments[1] {
  case "pack": _ = try pack(first, URL(fileURLWithPath: arguments[3]))
  case "large": try large(first)
  default: try unpack(first, Array(files(URL(fileURLWithPath: arguments[4])).dropFirst()), to: URL(fileURLWithPath: arguments[3]))
  }
} else {
  try selfCheck()
  print("Swift backup archive: \(checks) checks passed")
}
