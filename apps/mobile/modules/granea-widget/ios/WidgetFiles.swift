import Foundation

struct WidgetPhoto: Codable {
  let id: String
  let file: String
}

struct WidgetManifest: Codable {
  let language: String
  let photos: [WidgetPhoto]
}

/// The small copies the widget shows, in the App Group that Granea shares with it. The config plugin also compiles
/// this file into the extension, which only reads. Granea can render the copies again, so they stay out of backups.
struct WidgetFiles {
  static let kind = "PhotoWidget"
  private static let manifestName = "manifest.json"
  private static let maxPhotos = 12
  private let folder: URL

  /// Nil when the build has no App Group.
  init?() {
    guard let group = Bundle.main.object(forInfoDictionaryKey: "GraneaWidgetGroup") as? String,
          let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else { return nil }
    folder = container.appendingPathComponent("granea-widget", isDirectory: true)
  }

  private static func isValid(_ name: String) -> Bool {
    name.range(of: "^[0-9a-z]{1,60}\\.jpg$", options: .regularExpression) != nil
  }

  func url(of photo: WidgetPhoto) -> URL {
    folder.appendingPathComponent(photo.file)
  }

  /// Nil until Granea has written for the first time. Photos whose file is gone are left out.
  func read() -> WidgetManifest? {
    guard let data = try? Data(contentsOf: folder.appendingPathComponent(Self.manifestName)),
          let manifest = try? JSONDecoder().decode(WidgetManifest.self, from: data) else { return nil }
    return existing(manifest)
  }

  private func existing(_ manifest: WidgetManifest) -> WidgetManifest {
    let photos = manifest.photos.prefix(Self.maxPhotos).filter {
      Self.isValid($0.file) && FileManager.default.fileExists(atPath: url(of: $0).path)
    }
    return WidgetManifest(language: manifest.language, photos: Array(photos))
  }

  /// Moves the new files in, then swaps the manifest, then deletes what it no longer names.
  func publish(_ text: String, names: [String], sources: [URL]) throws {
    let manager = FileManager.default
    defer { for source in sources { try? manager.removeItem(at: source) } }
    guard names.count == sources.count, names.allSatisfy(Self.isValid) else { throw CocoaError(.fileWriteInvalidFileName) }
    try manager.createDirectory(at: folder, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    var excluded = folder
    try excluded.setResourceValues(values)
    for (name, source) in zip(names, sources) {
      let target = folder.appendingPathComponent(name)
      if manager.fileExists(atPath: target.path) { try manager.removeItem(at: target) }
      try manager.moveItem(at: source, to: target)
    }
    let manifest = existing(try JSONDecoder().decode(WidgetManifest.self, from: Data(text.utf8)))
    try JSONEncoder().encode(manifest).write(to: folder.appendingPathComponent(Self.manifestName), options: .atomic)
    let kept = Set(manifest.photos.map(\.file) + [Self.manifestName])
    for name in try manager.contentsOfDirectory(atPath: folder.path) where !kept.contains(name) {
      try? manager.removeItem(at: folder.appendingPathComponent(name))
    }
  }

  func clear() throws {
    guard FileManager.default.fileExists(atPath: folder.path) else { return }
    try FileManager.default.removeItem(at: folder)
  }
}
