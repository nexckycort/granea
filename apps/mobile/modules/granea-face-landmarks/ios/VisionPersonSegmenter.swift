import CoreVideo
import Foundation
import Vision

private let maxMaskEdge = 1024

/// Confidence that each place belongs to a person, `width * height` bytes, 255 for full confidence.
func segmentGraneaPeople(_ uri: String, width: Int, height: Int) throws -> Data {
  guard (1...maxMaskEdge).contains(width), (1...maxMaskEdge).contains(height) else {
    throw PersonSegmentationError.invalidSize
  }
  let image = try readGraneaPhoto(uri)
  let request = VNGeneratePersonSegmentationRequest()
  request.qualityLevel = .accurate
  request.outputPixelFormat = kCVPixelFormatType_OneComponent8
  try VNImageRequestHandler(cgImage: image, orientation: .up, options: [:]).perform([request])
  guard let mask = request.results?.first?.pixelBuffer else {
    throw PersonSegmentationError.noResult
  }
  return try resample(mask, width: width, height: height)
}

/// Averages the source pixels under each output pixel. Vision stretches the photo to a fixed mask size.
private func resample(_ mask: CVPixelBuffer, width: Int, height: Int) throws -> Data {
  CVPixelBufferLockBaseAddress(mask, .readOnly)
  defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
  guard let base = CVPixelBufferGetBaseAddress(mask) else { throw PersonSegmentationError.noResult }
  let source = base.assumingMemoryBound(to: UInt8.self)
  let stride = CVPixelBufferGetBytesPerRow(mask)
  let sourceWidth = CVPixelBufferGetWidth(mask), sourceHeight = CVPixelBufferGetHeight(mask)
  var result = Data(count: width * height)
  result.withUnsafeMutableBytes { (output: UnsafeMutableRawBufferPointer) in
    for y in 0..<height {
      let top = y * sourceHeight / height, bottom = max(top + 1, (y + 1) * sourceHeight / height)
      for x in 0..<width {
        let left = x * sourceWidth / width, right = max(left + 1, (x + 1) * sourceWidth / width)
        var sum = 0
        for row in top..<bottom {
          for column in left..<right { sum += Int(source[row * stride + column]) }
        }
        output[y * width + x] = UInt8(sum / ((bottom - top) * (right - left)))
      }
    }
  }
  return result
}

private enum PersonSegmentationError: Error {
  case invalidSize
  case noResult
}
