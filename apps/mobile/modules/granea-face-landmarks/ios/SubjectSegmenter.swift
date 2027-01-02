import CoreGraphics
import CoreML
import Foundation

private let edge = 192
private enum SubjectError: Error {
  case missingModel, invalidImage, invalidMask
}

private func bundledModel() throws -> URL {
  guard let url = Bundle.main.url(forResource: "GraneaSegmentation", withExtension: "bundle"),
        let bundle = Bundle(url: url) else { throw SubjectError.missingModel }
  if let compiled = bundle.url(forResource: "GraneaSubject", withExtension: "mlmodelc") {
    return compiled
  }
  // Some CocoaPods configurations copy the source model as a resource.
  guard let source = bundle.url(forResource: "GraneaSubject", withExtension: "mlmodel") else {
    throw SubjectError.missingModel
  }
  return try MLModel.compileModel(at: source)
}

// Keep only the compiled location between scans. The editor can need the memory for a full-size export.
private let modelURL = Result { try bundledModel() }

func segmentGraneaObject(_ uri: String, width: Int, height: Int, model: URL? = nil) throws -> Data {
  guard (1...1024).contains(width), (1...1024).contains(height) else { throw SubjectError.invalidMask }
  let image = try readGraneaPhoto(uri)
  let input = try MLDictionaryFeatureProvider(dictionary: ["photo": try pixels(image)])
  let network = try MLModel(contentsOf: model ?? modelURL.get(), configuration: MLModelConfiguration())
  let prediction = try network.prediction(from: input)
  guard let scores = prediction.featureValue(for: "subject")?.multiArrayValue,
        scores.dataType == .float32, scores.shape.map({ $0.intValue }) == [1, edge, edge, 1] else {
    throw SubjectError.invalidMask
  }
  return try resample(scores, width: width, height: height)
}

/// The model expects unrotated RGB in [0,1] and normalizes by the brightest channel itself.
private func pixels(_ image: CGImage) throws -> MLMultiArray {
  guard let space = CGColorSpace(name: CGColorSpace.sRGB),
        let context = CGContext(data: nil, width: edge, height: edge, bitsPerComponent: 8,
          bytesPerRow: edge * 4, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else {
    throw SubjectError.invalidImage
  }
  let bounds = CGRect(x: 0, y: 0, width: edge, height: edge)
  context.interpolationQuality = .high
  context.setFillColor(red: 1, green: 1, blue: 1, alpha: 1)
  context.fill(bounds)
  context.draw(image, in: bounds)
  guard let rgb = context.data?.assumingMemoryBound(to: UInt8.self) else { throw SubjectError.invalidImage }
  let side = NSNumber(value: edge)
  let input = try MLMultiArray(shape: [1, side, side, 3], dataType: .float32)
  let data = input.dataPointer.assumingMemoryBound(to: Float.self)
  for i in 0..<(edge * edge) {
    for c in 0..<3 { data[i * 3 + c] = Float(rgb[i * 4 + c]) / 255 }
  }
  return input
}

private func resample(_ scores: MLMultiArray, width: Int, height: Int) throws -> Data {
  let values = scores.dataPointer.assumingMemoryBound(to: Float.self)
  let row = scores.strides[1].intValue, column = scores.strides[2].intValue
  var data = Data(count: width * height)
  try data.withUnsafeMutableBytes { (output: UnsafeMutableRawBufferPointer) in
    for y in 0..<height {
      let v = max(0, (Float(y) + 0.5) * Float(edge) / Float(height) - 0.5)
      let top = Int(v) * row, bottom = min(edge - 1, Int(v) + 1) * row
      for x in 0..<width {
        let u = max(0, (Float(x) + 0.5) * Float(edge) / Float(width) - 0.5)
        let left = Int(u) * column, right = min(edge - 1, Int(u) + 1) * column
        func sample(_ offset: Int) -> Float {
          let a = values[offset + left], b = values[offset + right]
          return a + (b - a) * (u - floor(u))
        }
        let a = sample(top)
        let value = a + (sample(bottom) - a) * (v - floor(v))
        guard value.isFinite else { throw SubjectError.invalidMask }
        output[y * width + x] = UInt8((min(1, max(0, value)) * 255).rounded())
      }
    }
  }
  return data
}
