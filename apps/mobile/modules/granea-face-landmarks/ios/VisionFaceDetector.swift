import Foundation
import ImageIO
import Vision

func detectGraneaFaces(_ uri: String) throws -> [String: Any] {
  let image = try readGraneaPhoto(uri)
  // Vision ships with the system, so detection needs no model in the app and no network.
  let request = VNDetectFaceLandmarksRequest()
  try VNImageRequestHandler(cgImage: image, orientation: .up, options: [:]).perform([request])
  let size = CGSize(width: image.width, height: image.height)
  return ["faces": (request.results ?? []).compactMap { describe($0, size) }]
}

/// Decodes the file as stored, without EXIF rotation, so results match how Skia draws it.
func readGraneaPhoto(_ uri: String) throws -> CGImage {
  guard let url = URL(string: uri), url.isFileURL,
        let source = CGImageSourceCreateWithURL(url as CFURL, nil),
        let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
    throw FaceLandmarksError.unreadableImage
  }
  return image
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
    "pupils": [line(marks.leftPupil), line(marks.rightPupil)],
    "brows": [[line(marks.leftEyebrow)], [line(marks.rightEyebrow)]],
    "noseBridge": [line(marks.noseCrest)],
    "noseBase": [line(marks.nose)]
  ]
}

private enum FaceLandmarksError: Error {
  case unreadableImage
}
