import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers
import os

/// Raw values are the error codes `src/import/raw-file.ts` turns into messages.
enum RawFailure: String, Error {
  case format = "ERR_RAW_FORMAT"
  case size = "ERR_RAW_SIZE"
  case memory = "ERR_RAW_MEMORY"
  case failed = "ERR_RAW_FAILED"
}

private let maxPixels = 64_000_000.0

/// Develops a RAW file from the cache into a new sRGB JPEG in the cache. The input is only read.
func developRaw(_ inputUri: String, to outputUri: String) throws -> [String: Int] {
  guard let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else {
    throw RawFailure.failed
  }
  let root = cache.resolvingSymlinksInPath().path + "/"
  func local(_ uri: String) throws -> URL {
    guard let url = URL(string: uri), url.isFileURL,
          url.resolvingSymlinksInPath().path.hasPrefix(root) else { throw RawFailure.failed }
    return url
  }
  let input = try local(inputUri)
  let output = try local(outputUri)
  guard output.pathExtension == "jpg", !FileManager.default.fileExists(atPath: output.path) else {
    throw RawFailure.failed
  }
  return try autoreleasepool {
    guard let source = CGImageSourceCreateWithURL(input as CFURL, nil),
          let type = CGImageSourceGetType(source),
          UTType(type as String)?.conforms(to: .rawImage) == true,
          let filter = CIRAWFilter(imageURL: input),
          !filter.supportedDecoderVersions.isEmpty else { throw RawFailure.format }
    let native = Double(filter.nativeSize.width) * Double(filter.nativeSize.height)
    guard native > 0 else { throw RawFailure.format }
    guard native <= maxPixels else { throw RawFailure.size }
    // Reports 0 where the system sets no limit, such as the simulator.
    let available = Double(os_proc_available_memory())
    guard available == 0 || available > native * 4 + 64_000_000 else { throw RawFailure.memory }

    guard let developed = filter.outputImage, !developed.extent.isInfinite else { throw RawFailure.format }
    let extent = developed.extent.integral
    // A much smaller result is an embedded preview, not a developed negative.
    guard Double(extent.width) * Double(extent.height) >= native * 0.8 else { throw RawFailure.format }
    // The filter already applied the orientation. Dropping the properties keeps viewers from applying
    // it again, and leaves out the location.
    let image = developed
      .transformed(by: CGAffineTransform(translationX: -extent.origin.x, y: -extent.origin.y))
      .settingProperties([:])
    guard let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) else { throw RawFailure.failed }
    let quality = CIImageRepresentationOption(rawValue: kCGImageDestinationLossyCompressionQuality as String)
    do {
      try CIContext(options: [.cacheIntermediates: false])
        .writeJPEGRepresentation(of: image, to: output, colorSpace: colorSpace, options: [quality: 0.95])
    } catch {
      try? FileManager.default.removeItem(at: output)
      throw RawFailure.failed
    }
    return ["width": Int(extent.width), "height": Int(extent.height)]
  }
}
