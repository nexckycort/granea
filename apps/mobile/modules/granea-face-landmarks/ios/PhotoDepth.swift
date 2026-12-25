// Not compiled yet: this file was written without a Mac. See docs/regression-coverage.md.
import AVFoundation
import CoreVideo
import Foundation
import ImageIO

/// Nearness of each place, `width * height` bytes, 255 for the closest one.
/// The original of a Portrait photo carries its own depth. For any other photo, Vision separates people from the
/// background, which gives two distances. The call fails when the photo shows no people either.
func estimateGraneaDepth(_ uri: String, original: String, width: Int, height: Int) throws -> Data {
  if let embedded = try embeddedDisparity(original, matching: Double(width) / Double(height)) {
    return try nearness(embedded, width: width, height: height)
  }
  let people = try segmentGraneaPeople(uri, width: width, height: height)
  let share = Double(people.lazy.filter { $0 > 127 }.count) / Double(max(1, people.count))
  guard share > 0.01, share < 0.97 else { throw PhotoDepthError.noDepth }
  // A person in the middle distance, so the focus can still tell both sides apart.
  return Data(people.map { UInt8(Double($0) * 0.8) })
}

private func embeddedDisparity(_ uri: String, matching aspect: Double) throws -> CVPixelBuffer? {
  guard let url = URL(string: uri), url.isFileURL,
        let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
  let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
  let stored = (properties?[kCGImagePropertyOrientation] as? NSNumber)?.uint32Value ?? 1
  let orientation = CGImagePropertyOrientation(rawValue: stored) ?? .up
  for type in [kCGImageAuxiliaryDataTypeDisparity, kCGImageAuxiliaryDataTypeDepth] {
    guard let info = CGImageSourceCopyAuxiliaryDataInfoAtIndex(source, 0, type) as? [AnyHashable: Any],
          let depth = try? AVDepthData(fromDictionaryRepresentation: info) else { continue }
    // The map is stored as the sensor saw it, while the preview is upright.
    let map = depth.applyingExifOrientation(orientation)
      .converting(toDepthDataType: kCVPixelFormatType_DisparityFloat32).depthDataMap
    // Another shape means the photo was cropped after it was taken, and the map no longer fits.
    let shape = Double(CVPixelBufferGetWidth(map)) / Double(CVPixelBufferGetHeight(map))
    if abs(shape / aspect - 1) < 0.03 { return map }
  }
  return nil
}

private func nearness(_ map: CVPixelBuffer, width: Int, height: Int) throws -> Data {
  CVPixelBufferLockBaseAddress(map, .readOnly)
  defer { CVPixelBufferUnlockBaseAddress(map, .readOnly) }
  guard let base = CVPixelBufferGetBaseAddress(map) else { throw PhotoDepthError.noDepth }
  let stride = CVPixelBufferGetBytesPerRow(map)
  let columns = CVPixelBufferGetWidth(map), rows = CVPixelBufferGetHeight(map)
  func value(_ column: Int, _ row: Int) -> Float {
    let line = base.advanced(by: row * stride).assumingMemoryBound(to: Float32.self)
    let found = line[column]
    return found.isFinite && found > 0 ? found : 0
  }
  var values = [Float](repeating: 0, count: width * height)
  for y in 0..<height {
    let v = max(0, (Float(y) + 0.5) * Float(rows) / Float(height) - 0.5)
    let top = min(rows - 1, Int(v)), bottom = min(rows - 1, top + 1)
    for x in 0..<width {
      let u = max(0, (Float(x) + 0.5) * Float(columns) / Float(width) - 0.5)
      let left = min(columns - 1, Int(u)), right = min(columns - 1, left + 1)
      let fx = u - Float(left), fy = v - Float(top)
      let upper = value(left, top) * (1 - fx) + value(right, top) * fx
      let lower = value(left, bottom) * (1 - fx) + value(right, bottom) * fx
      values[y * width + x] = upper * (1 - fy) + lower * fy
    }
  }
  guard let closest = values.max(), closest > 0 else { throw PhotoDepthError.noDepth }
  return Data(values.map { UInt8(min(255, max(0, $0 / closest * 255 + 0.5))) })
}

private enum PhotoDepthError: Error {
  case noDepth
}
