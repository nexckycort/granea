import Foundation

/// File operations inside one folder. Every path is relative to it and checked.
struct BackupFiles {
  let root: URL
  private var manager: FileManager { .default }

  func file(_ path: String) throws -> URL { try BackupArchive.resolve(root, path) }

  /// Regular files below the given folders. Links are never followed.
  func list(_ folders: [String]) throws -> [ArchiveFile] {
    var found: [ArchiveFile] = []
    func visit(_ path: String, optional: Bool = false) throws {
      let url = root.appendingPathComponent(path)
      let attributes: [FileAttributeKey: Any]
      do {
        attributes = try manager.attributesOfItem(atPath: url.path)
      } catch let error as CocoaError where optional && error.code == .fileReadNoSuchFile {
        return
      }
      guard let type = attributes[.type] as? FileAttributeType else { throw BackupError.access }
      if type == .typeDirectory {
        for name in try manager.contentsOfDirectory(atPath: url.path).sorted() { try visit(path + "/" + name) }
      } else if type == .typeRegular {
        guard let size = attributes[.size] as? NSNumber else { throw BackupError.access }
        found.append(ArchiveFile(path: path, size: size.int64Value))
      }
    }
    for folder in folders {
      _ = try file(folder)
      try visit(folder, optional: true)
    }
    return found
  }

  /// Renames files on the same volume. Without `replace`, an existing destination is an error. With it, a
  /// missing source means an earlier attempt already moved it, so an interrupted replacement can be repeated.
  func move(from: [String], to: [String], replace: Bool) throws {
    guard from.count == to.count else { throw BackupError.changed }
    for (source, target) in zip(from, to) {
      let origin = try file(source)
      let destination = try file(target)
      if replace && !manager.fileExists(atPath: origin.path) { continue }
      try manager.createDirectory(at: destination.deletingLastPathComponent(), withIntermediateDirectories: true)
      if manager.fileExists(atPath: destination.path) {
        guard replace else { throw BackupError.changed }
        guard rename(origin.path, destination.path) == 0 else { throw BackupError.access }
      } else {
        try manager.moveItem(at: origin, to: destination)
      }
    }
  }

  func remove(_ paths: [String]) throws {
    for path in paths {
      let url = try file(path)
      if manager.fileExists(atPath: url.path) { try manager.removeItem(at: url) }
    }
  }

  func identical(_ first: String, _ second: String) throws -> Bool {
    let a = try file(first)
    let b = try file(second)
    guard let size = BackupArchive.size(of: a), size == BackupArchive.size(of: b) else { return false }
    return manager.contentsEqual(atPath: a.path, andPath: b.path)
  }
}
