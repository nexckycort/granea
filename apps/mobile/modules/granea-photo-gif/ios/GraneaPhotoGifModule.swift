import ExpoModulesCore
import Foundation
import ImageIO
import UniformTypeIdentifiers

public class GraneaPhotoGifModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GraneaPhotoGif")
    AsyncFunction("encode") { (frames: [String], outputUri: String, delayCentiseconds: Int) -> String in
      guard (2...24).contains(frames.count), (2...200).contains(delayCentiseconds),
            let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else {
        throw GifError.invalidInput
      }
      let root = cache.resolvingSymlinksInPath().path + "/"
      func local(_ uri: String) throws -> URL {
        guard let url = URL(string: uri), url.isFileURL,
              url.resolvingSymlinksInPath().path.hasPrefix(root) else { throw GifError.invalidInput }
        return url
      }
      let output = try local(outputUri)
      guard output.pathExtension == "gif", !FileManager.default.fileExists(atPath: output.path),
            let destination = CGImageDestinationCreateWithURL(output as CFURL, UTType.gif.identifier as CFString, frames.count, nil) else {
        throw GifError.invalidInput
      }
      let gifProperties = [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFLoopCount: 0]] as CFDictionary
      CGImageDestinationSetProperties(destination, gifProperties)
      let delay = Double(delayCentiseconds) / 100
      let frameProperties = [kCGImagePropertyGIFDictionary: [
        kCGImagePropertyGIFDelayTime: delay,
        kCGImagePropertyGIFUnclampedDelayTime: delay
      ]] as CFDictionary
      do {
        var dimensions: (Int, Int)?
        for frame in frames {
          try autoreleasepool {
            let url = try local(frame)
            guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
                  let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
                  (1...640).contains(image.width), (1...640).contains(image.height) else {
              throw GifError.invalidInput
            }
            if let dimensions, dimensions != (image.width, image.height) { throw GifError.invalidInput }
            dimensions = (image.width, image.height)
            CGImageDestinationAddImage(destination, image, frameProperties)
          }
        }
        guard CGImageDestinationFinalize(destination) else { throw GifError.encodeFailed }
        return outputUri
      } catch {
        try? FileManager.default.removeItem(at: output)
        throw error
      }
    }
  }
}

private enum GifError: Error {
  case invalidInput
  case encodeFailed
}
