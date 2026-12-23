import Foundation

/// The code reaches JavaScript, which decides what the user reads.
struct BackupError: Error {
  let code: String
  static let cancelled = BackupError(code: "ERR_BACKUP_CANCELLED")
  static let changed = BackupError(code: "ERR_BACKUP_CHANGED")
  static let damaged = BackupError(code: "ERR_BACKUP_DAMAGED")
  static let format = BackupError(code: "ERR_BACKUP_FORMAT")
  static let access = BackupError(code: "ERR_BACKUP_ACCESS")
}

final class Cancellation {
  private let lock = NSLock()
  private var requested = false
  func set(_ value: Bool) {
    lock.lock()
    requested = value
    lock.unlock()
  }
  func check() throws {
    lock.lock()
    defer { lock.unlock() }
    if requested { throw BackupError.cancelled }
  }
}

struct ArchiveFile {
  let path: String
  let size: Int64
}

struct CRC32 {
  private static let table: [UInt32] = (0..<256).map { value in
    (0..<8).reduce(UInt32(value)) { crc, _ in crc & 1 == 1 ? (crc >> 1) ^ 0xEDB8_8320 : crc >> 1 }
  }
  private var state: UInt32 = 0xFFFF_FFFF
  var value: UInt32 { state ^ 0xFFFF_FFFF }
  mutating func update(_ data: Data) {
    var crc = state
    CRC32.table.withUnsafeBufferPointer { table in
      data.withUnsafeBytes { bytes in
        for byte in bytes { crc = (crc >> 8) ^ table[Int((crc ^ UInt32(byte)) & 0xFF)] }
      }
    }
    state = crc
  }
}

/// The Swift counterpart of BackupArchive.kt. Both sides read each other's backups: ZIP files without
/// compression whose first entry is the manifest, read front to back and one buffer at a time.
enum BackupArchive {
  static let manifestName = "manifest.json"
  static let maxManifest: Int64 = 32 * 1024 * 1024
  static let maxFile: Int64 = 2 * 1024 * 1024 * 1024 - 1
  private static let bufferSize = 256 * 1024
  private static let localHeader: UInt32 = 0x0403_4B50
  private static let centralHeader: UInt32 = 0x0201_4B50
  private static let allowed = Set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-")

  static func safePath(_ path: String) -> Bool {
    path.utf8.count <= 512 && path.split(separator: "/", omittingEmptySubsequences: false).allSatisfy { part in
      (1...200).contains(part.count) && part.first != "." && part.allSatisfy(allowed.contains)
    }
  }

  /// The parts of a safe path cannot climb out of the folder, and extraction never creates links.
  static func resolve(_ root: URL, _ path: String) throws -> URL {
    guard safePath(path) else { throw BackupError.damaged }
    return root.appendingPathComponent(path, isDirectory: false)
  }

  // MARK: Writing

  /// Each file is read twice: a stored entry needs its checksum before its bytes.
  static func write(to destination: URL, files: [(ArchiveFile, URL)], cancellation: Cancellation, progress: (Int64) -> Void) throws {
    guard FileManager.default.createFile(atPath: destination.path, contents: nil) else { throw BackupError.access }
    let output = try FileHandle(forWritingTo: destination)
    defer { try? output.close() }
    var central = Data()
    var offset: UInt64 = 0
    var done: Int64 = 0
    for (expected, source) in files {
      try cancellation.check()
      guard expected.size <= maxFile, size(of: source) == expected.size else { throw BackupError.changed }
      var crc = CRC32()
      var measured: Int64 = 0
      try read(source, cancellation) { crc.update($0); measured += Int64($0.count) }
      guard measured == expected.size else { throw BackupError.changed }

      let name = Data(expected.path.utf8)
      var fields = Data()
      fields.append16(0x0800)  // UTF-8 name
      fields.append16(0)  // stored
      fields.append16(0)  // 00:00
      fields.append16(0x5121)  // 2020-09-01, the same for every file
      fields.append32(crc.value)
      fields.append32(UInt32(expected.size))
      fields.append32(UInt32(expected.size))
      fields.append16(UInt16(name.count))

      var header = Data()
      header.append32(localHeader)
      header.append16(20)
      header.append(fields)
      header.append16(0)
      header.append(name)
      try output.write(contentsOf: header)

      var copied = CRC32()
      var written: Int64 = 0
      try read(source, cancellation) { chunk in
        copied.update(chunk)
        written += Int64(chunk.count)
        try output.write(contentsOf: chunk)
        done += Int64(chunk.count)
        progress(done)
      }
      guard written == expected.size, copied.value == crc.value else { throw BackupError.changed }

      let far = offset >= UInt64(UInt32.max)
      central.append32(centralHeader)
      central.append16(far ? 45 : 20)
      central.append16(far ? 45 : 20)
      central.append(fields)
      central.append16(far ? 12 : 0)
      central.append16(0)
      central.append16(0)
      central.append16(0)
      central.append32(0)
      central.append32(far ? UInt32.max : UInt32(offset))
      central.append(name)
      if far {
        central.append16(1)
        central.append16(8)
        central.append64(offset)
      }
      offset += UInt64(header.count) + UInt64(expected.size)
    }
    try output.write(contentsOf: central)
    try output.write(contentsOf: ending(count: UInt64(files.count), size: UInt64(central.count), offset: offset))
    try output.synchronize()
  }

  private static func ending(count: UInt64, size: UInt64, offset: UInt64) -> Data {
    var end = Data()
    let large = count >= UInt64(UInt16.max) || offset >= UInt64(UInt32.max) || size >= UInt64(UInt32.max)
    if large {
      end.append32(0x0606_4B50)
      end.append64(44)
      end.append16(45)
      end.append16(45)
      end.append32(0)
      end.append32(0)
      end.append64(count)
      end.append64(count)
      end.append64(size)
      end.append64(offset)
      end.append32(0x0706_4B50)
      end.append32(0)
      end.append64(offset + size)
      end.append32(1)
    }
    end.append32(0x0605_4B50)
    end.append16(0)
    end.append16(0)
    end.append16(large ? UInt16.max : UInt16(count))
    end.append16(large ? UInt16.max : UInt16(count))
    end.append32(large ? UInt32.max : UInt32(size))
    end.append32(large ? UInt32.max : UInt32(offset))
    end.append16(0)
    return end
  }

  // MARK: Reading

  private struct Entry {
    let name: String
    let size: Int64
    let crc: UInt32
  }

  static func readManifest(_ archive: URL) throws -> String {
    let input = try FileHandle(forReadingFrom: archive)
    defer { try? input.close() }
    guard let entry = try? nextEntry(input), entry.name == manifestName, (1...maxManifest).contains(entry.size) else {
      throw BackupError.format
    }
    var data = Data()
    try copy(input, entry, Cancellation()) { data.append($0) }
    guard let text = String(data: data, encoding: .utf8) else { throw BackupError.damaged }
    return text
  }

  /// Extracts exactly the given files into an empty folder. `expected` leaves out the manifest.
  static func extract(_ archive: URL, to root: URL, expected: [ArchiveFile], cancellation: Cancellation, progress: (Int64) -> Void) throws {
    let input = try FileHandle(forReadingFrom: archive)
    defer { try? input.close() }
    guard let manifest = try nextEntry(input), manifest.name == manifestName, manifest.size <= maxManifest else {
      throw BackupError.damaged
    }
    try copy(input, manifest, cancellation) { _ in }
    var done: Int64 = 0
    for file in expected {
      try cancellation.check()
      guard let entry = try nextEntry(input), entry.name == file.path, entry.size == file.size, file.size <= maxFile else {
        throw BackupError.damaged
      }
      let target = try resolve(root, file.path)
      try FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
      guard !FileManager.default.fileExists(atPath: target.path) else { throw BackupError.damaged }
      guard FileManager.default.createFile(atPath: target.path, contents: nil) else { throw BackupError.access }
      let output = try FileHandle(forWritingTo: target)
      defer { try? output.close() }
      try copy(input, entry, cancellation) { chunk in
        try output.write(contentsOf: chunk)
        done += Int64(chunk.count)
        progress(done)
      }
    }
    guard try nextEntry(input) == nil else { throw BackupError.damaged }
  }

  /// Returns nil at the list of files that closes the archive.
  private static func nextEntry(_ input: FileHandle) throws -> Entry? {
    let signature = try exactly(input, 4).number(0, 4)
    if signature == UInt64(centralHeader) { return nil }
    guard signature == UInt64(localHeader) else { throw BackupError.damaged }
    let header = try exactly(input, 26)
    let flags = header.number(2, 2)
    let size = header.number(18, 4)
    guard flags & ~0x0800 == 0, header.number(4, 2) == 0, header.number(14, 4) == size, size <= UInt64(maxFile) else {
      throw BackupError.damaged
    }
    guard let name = String(data: try exactly(input, Int(header.number(22, 2))), encoding: .utf8) else { throw BackupError.damaged }
    _ = try exactly(input, Int(header.number(24, 2)))
    return Entry(name: name, size: Int64(size), crc: UInt32(header.number(10, 4)))
  }

  private static func exactly(_ input: FileHandle, _ count: Int) throws -> Data {
    if count == 0 { return Data() }
    guard let data = try input.read(upToCount: count), data.count == count else { throw BackupError.damaged }
    return data
  }

  private static func copy(_ input: FileHandle, _ entry: Entry, _ cancellation: Cancellation, _ consume: (Data) throws -> Void) throws {
    var crc = CRC32()
    var left = entry.size
    while left > 0 {
      try pooled {
        try cancellation.check()
        guard let chunk = try input.read(upToCount: Int(min(left, Int64(bufferSize)))), !chunk.isEmpty else { throw BackupError.damaged }
        crc.update(chunk)
        left -= Int64(chunk.count)
        try consume(chunk)
      }
    }
    guard crc.value == entry.crc else { throw BackupError.damaged }
  }

  private static func read(_ source: URL, _ cancellation: Cancellation, _ consume: (Data) throws -> Void) throws {
    let input = try FileHandle(forReadingFrom: source)
    defer { try? input.close() }
    var more = true
    while more {
      try pooled {
        try cancellation.check()
        if let chunk = try input.read(upToCount: bufferSize), !chunk.isEmpty { try consume(chunk) } else { more = false }
      }
    }
  }

  /// Without a pool, the buffers of a long loop stay in memory until it ends.
  private static func pooled(_ body: () throws -> Void) rethrows {
    #if canImport(ObjectiveC)
      try autoreleasepool(invoking: body)
    #else
      try body()
    #endif
  }

  static func size(of file: URL) -> Int64? {
    let attributes = try? FileManager.default.attributesOfItem(atPath: file.path)
    guard attributes?[.type] as? FileAttributeType == .typeRegular else { return nil }
    return (attributes?[.size] as? NSNumber)?.int64Value
  }
}

extension Data {
  fileprivate mutating func append16(_ value: UInt16) { appendNumber(UInt64(value), 2) }
  fileprivate mutating func append32(_ value: UInt32) { appendNumber(UInt64(value), 4) }
  fileprivate mutating func append64(_ value: UInt64) { appendNumber(value, 8) }
  private mutating func appendNumber(_ value: UInt64, _ count: Int) {
    for index in 0..<count { append(UInt8(truncatingIfNeeded: value >> (8 * UInt64(index)))) }
  }
  fileprivate func number(_ offset: Int, _ count: Int) -> UInt64 {
    (0..<count).reduce(0) { $0 | UInt64(self[startIndex + offset + $1]) << (8 * UInt64($1)) }
  }
}
