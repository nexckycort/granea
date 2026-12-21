import ExpoModulesCore
import Foundation
import ImageIO
import Vision

public class GraneaFaceLandmarksModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GraneaFaceLandmarks")
    AsyncFunction("detect") { (uri: String) -> [String: Any] in
      // The file is decoded as stored, without EXIF rotation, so landmarks match how Skia draws it.
      guard let url = URL(string: uri), url.isFileURL,
            let source = CGImageSourceCreateWithURL(url as CFURL, nil),
            let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
        throw FaceLandmarksError.unreadableImage
      }
      // Vision ships with the system, so detection needs no model in the app and no network.
      let request = VNDetectFaceLandmarksRequest()
      try VNImageRequestHandler(cgImage: image, orientation: .up, options: [:]).perform([request])
      let size = CGSize(width: image.width, height: image.height)
      return ["faces": (request.results ?? []).compactMap { describe($0, size) }]
    }
  }
}

private func describe(_ face: VNFaceObservation, _ size: CGSize) -> [String: Any]? {
  guard let marks = face.landmarks else { return nil }
  // Vision counts y from the bottom of the image.
  func line(_ region: VNFaceLandmarkRegion2D?) -> [Double] {
    guard let region else { return [] }
    return region.pointsInImage(imageSize: size).flatMap { [Double($0.x / size.width), Double(1 - $0.y / size.height)] }
  }
  let box = face.boundingBox
  return [
    "bounds": [Double(box.minX), Double(1 - box.maxY), Double(box.width), Double(box.height)],
    "outline": [line(marks.faceContour)],
    "lipsOuter": [line(marks.outerLips)],
    "lipsInner": [line(marks.innerLips)],
    "eyes": [[line(marks.leftEye)], [line(marks.rightEye)]],
    "brows": [[line(marks.leftEyebrow)], [line(marks.rightEyebrow)]],
    "noseBridge": [line(marks.noseCrest)],
    "noseBase": [line(marks.nose)]
  ]
}

private enum FaceLandmarksError: Error {
  case unreadableImage
}
