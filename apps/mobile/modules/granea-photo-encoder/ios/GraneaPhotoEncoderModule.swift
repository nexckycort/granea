import CoreGraphics
import ExpoModulesCore
import Foundation
import ImageIO
import UniformTypeIdentifiers

private struct Pixels {
  let data: Data
  let width: Int
  let height: Int
}

public class GraneaPhotoEncoderModule: Module {
  private var loaded: Pixels?

  public func definition() -> ModuleDefinition {
    Name("GraneaPhotoEncoder")

    Function("supportsHeif") { () -> Bool in
      let types = CGImageDestinationCopyTypeIdentifiers() as? [String]
      return types?.contains(UTType.heic.identifier) == true
    }

    // See docs/adr/0005-heif-and-hdr-export.md.
    Function("supportsGainMap") { () -> Bool in false }

    Function("totalMemory") { () -> Double in Double(ProcessInfo.processInfo.physicalMemory) }

    // Runs on the JavaScript thread, the only one that may read the typed array.
    Function("load") { (pixels: Uint8Array, width: Int, height: Int) in
      guard width > 0, height > 0, pixels.byteLength == width * height * 4 else {
        throw EncoderError.invalidInput
      }
      self.loaded = Pixels(data: Data(bytes: pixels.rawPointer, count: pixels.byteLength), width: width, height: height)
    }

    Function("unload") { () -> Void in self.loaded = nil }

    AsyncFunction("writeHeif") { (outputUri: String, quality: Int) in
      guard let photo = self.loaded else { throw EncoderError.invalidInput }
      let output = try cacheFile(outputUri)
      try autoreleasepool { try writeHeif(photo, to: output, quality: quality) }
    }
  }
}

private func cacheFile(_ uri: String) throws -> URL {
  guard let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first,
        let url = URL(string: uri), url.isFileURL,
        url.resolvingSymlinksInPath().path.hasPrefix(cache.resolvingSymlinksInPath().path + "/"),
        url.pathExtension == "heic", !FileManager.default.fileExists(atPath: url.path) else {
    throw EncoderError.invalidInput
  }
  return url
}

/// Writes upright sRGB pixels without any metadata of the original, like the JPEG and PNG exports.
private func writeHeif(_ photo: Pixels, to output: URL, quality: Int) throws {
  let layout = CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue).union(.byteOrder32Big)
  guard let colorSpace = CGColorSpace(name: CGColorSpace.sRGB),
        let provider = CGDataProvider(data: photo.data as CFData),
        let image = CGImage(
          width: photo.width, height: photo.height, bitsPerComponent: 8, bitsPerPixel: 32,
          bytesPerRow: photo.width * 4, space: colorSpace, bitmapInfo: layout, provider: provider,
          decode: nil, shouldInterpolate: false, intent: .defaultIntent
        ),
        let destination = CGImageDestinationCreateWithURL(output as CFURL, UTType.heic.identifier as CFString, 1, nil) else {
    throw EncoderError.encodeFailed
  }
  let options = [kCGImageDestinationLossyCompressionQuality: Double(min(max(quality, 1), 100)) / 100] as CFDictionary
  CGImageDestinationAddImage(destination, image, options)
  guard CGImageDestinationFinalize(destination) else {
    try? FileManager.default.removeItem(at: output)
    throw EncoderError.encodeFailed
  }
}

private enum EncoderError: Error {
  case invalidInput
  case encodeFailed
}
