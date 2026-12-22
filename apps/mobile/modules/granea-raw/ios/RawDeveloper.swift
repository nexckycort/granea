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
/// Folder of the document directory where `src/raw/raw-files.ts` keeps the negatives.
private let negatives = "granea-raw"
/// Creating a context compiles its kernels again, which previews would pay on every change.
private let context = CIContext(options: [.cacheIntermediates: false])

struct RawSettings {
  let exposure: Double
  let balance: (temperature: Double, tint: Double)?
  /// Longest side of the result, or zero for full size.
  let maxSide: Int
}

/// Develops a RAW file from the cache or the private negatives into a new sRGB JPEG in the cache. The
/// input is only read. The result includes the white balance the camera recorded.
func developRaw(_ inputUri: String, to outputUri: String, settings: RawSettings) throws -> [String: Double] {
  guard let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first,
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else {
    throw RawFailure.failed
  }
  func local(_ uri: String, in roots: [URL]) throws -> URL {
    guard let url = URL(string: uri), url.isFileURL else { throw RawFailure.failed }
    let path = url.resolvingSymlinksInPath().path
    guard roots.contains(where: { path.hasPrefix($0.resolvingSymlinksInPath().path + "/") }) else {
      throw RawFailure.failed
    }
    return url
  }
  let input = try local(inputUri, in: [cache, documents.appendingPathComponent(negatives, isDirectory: true)])
  let output = try local(outputUri, in: [cache])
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
    let longest = Double(max(filter.nativeSize.width, filter.nativeSize.height))
    let scale = settings.maxSide > 0 ? min(1, Double(settings.maxSide) / longest) : 1
    let pixels = native * scale * scale
    // Reports 0 where the system sets no limit, such as the simulator.
    let available = Double(os_proc_available_memory())
    guard available == 0 || available > pixels * 4 + 64_000_000 else { throw RawFailure.memory }

    let recorded = (temperature: Double(filter.neutralTemperature), tint: Double(filter.neutralTint))
    filter.scaleFactor = Float(scale)
    // The filter applies both to the sensor data, before the tone curve and any 8-bit rounding.
    filter.exposure = Float(min(max(settings.exposure, -5), 5))
    if let balance = settings.balance {
      filter.neutralTemperature = Float(min(max(balance.temperature, 1500), 50000))
      filter.neutralTint = Float(min(max(balance.tint, -150), 150))
    }

    guard let developed = filter.outputImage, !developed.extent.isInfinite else { throw RawFailure.format }
    let extent = developed.extent.integral
    // A much smaller result is an embedded preview, not a developed negative.
    guard Double(extent.width) * Double(extent.height) >= pixels * 0.8 else { throw RawFailure.format }
    // The filter already applied the orientation. Dropping the properties keeps viewers from applying
    // it again, and leaves out the location.
    // Scaling can end between pixels, and clamping keeps that from darkening the last row.
    let image = developed
      .clampedToExtent()
      .cropped(to: extent)
      .transformed(by: CGAffineTransform(translationX: -extent.origin.x, y: -extent.origin.y))
      .settingProperties([:])
    guard let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) else { throw RawFailure.failed }
    let quality = CIImageRepresentationOption(rawValue: kCGImageDestinationLossyCompressionQuality as String)
    do {
      try context.writeJPEGRepresentation(of: image, to: output, colorSpace: colorSpace, options: [quality: 0.95])
    } catch {
      try? FileManager.default.removeItem(at: output)
      throw RawFailure.failed
    }
    return [
      "width": Double(extent.width), "height": Double(extent.height),
      "temperature": recorded.temperature, "tint": recorded.tint
    ]
  }
}
