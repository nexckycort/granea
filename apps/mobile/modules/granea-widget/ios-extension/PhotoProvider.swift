import CoreGraphics
import Foundation
import ImageIO
import WidgetKit

struct EntryPhoto {
  let id: String
  let url: URL
  let number: Int
  let total: Int

  /// Decodes no more pixels than the widget shows, because the system stops extensions that use over 30 MB.
  func image(covering size: CGSize, scale: CGFloat) -> CGImage? {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, [kCGImageSourceShouldCache: false] as CFDictionary),
          let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
          let width = (properties[kCGImagePropertyPixelWidth] as? NSNumber)?.doubleValue,
          let height = (properties[kCGImagePropertyPixelHeight] as? NSNumber)?.doubleValue,
          width > 0, height > 0 else { return nil }
    let cover = max(Double(size.width * scale) / width, Double(size.height * scale) / height)
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceThumbnailMaxPixelSize: max(1, Int((max(width, height) * min(1, cover)).rounded(.up)))
    ]
    return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
  }
}

struct PhotoEntry: TimelineEntry {
  let date: Date
  let size: CGSize
  let texts: WidgetTexts
  /// Whether Granea has already told the widget which photos there are.
  let isWritten: Bool
  let photo: EntryPhoto?

  var link: URL? {
    guard let photo else { return URL(string: isWritten ? "granea://camera" : "granea://widget") }
    let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_"))
    return photo.id.addingPercentEncoding(withAllowedCharacters: allowed).flatMap { URL(string: "granea://widget/photo/" + $0) }
  }
}

struct PhotoProvider: TimelineProvider {
  /// Twelve photos last three hours, far below the number of reloads iOS allows in a day.
  private static let turn: TimeInterval = 15 * 60

  func placeholder(in context: Context) -> PhotoEntry {
    PhotoEntry(date: Date(), size: context.displaySize, texts: .system, isWritten: false, photo: nil)
  }

  func getSnapshot(in context: Context, completion: @escaping (PhotoEntry) -> Void) {
    completion(makeEntries(in: context)[0])
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<PhotoEntry>) -> Void) {
    let entries = makeEntries(in: context)
    // Granea reloads the timeline when the library changes, so a still widget has nothing to wait for.
    completion(Timeline(entries: entries, policy: entries.count > 1 ? .atEnd : .never))
  }

  /// Always has at least one entry. Only the paths are kept, and each photo is decoded when it is drawn.
  private func makeEntries(in context: Context) -> [PhotoEntry] {
    let files = WidgetFiles()
    let manifest = files?.read()
    let texts = manifest.map { WidgetTexts(language: $0.language) } ?? .system
    let now = Date()
    guard let files, let manifest, !manifest.photos.isEmpty else {
      return [PhotoEntry(date: now, size: context.displaySize, texts: texts, isWritten: manifest != nil, photo: nil)]
    }
    return manifest.photos.enumerated().map { index, photo in
      PhotoEntry(
        date: now.addingTimeInterval(Double(index) * Self.turn),
        size: context.displaySize,
        texts: texts,
        isWritten: true,
        photo: EntryPhoto(id: photo.id, url: files.url(of: photo), number: index + 1, total: manifest.photos.count)
      )
    }
  }
}
