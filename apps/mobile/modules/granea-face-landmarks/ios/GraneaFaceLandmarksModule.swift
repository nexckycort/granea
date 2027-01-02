import ExpoModulesCore
import Foundation

public class GraneaFaceLandmarksModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GraneaFaceLandmarks")
    AsyncFunction("detect") { (uri: String) -> [String: Any] in
      try detectGraneaFaces(uri)
    }
    // Vision has no face limit, so both functions run the same request. Android needs a separate one.
    AsyncFunction("detectPeople") { (uri: String) -> [String: Any] in
      try detectGraneaFaces(uri)
    }
    // Vision separates people, but it has no public request for hair or sky.
    Constant("segments") { () -> [String] in ["person", "object"] }
    AsyncFunction("segmentPeople") { (uri: String, width: Int, height: Int) -> Data in
      try segmentGraneaPeople(uri, width: width, height: height)
    }
    AsyncFunction("segmentObject") { (uri: String, width: Int, height: Int) -> Data in
      try segmentGraneaObject(uri, width: width, height: height)
    }
    Constant("depth") { () -> Bool in true }
    AsyncFunction("estimateDepth") { (uri: String, original: String, width: Int, height: Int) -> Data in
      try estimateGraneaDepth(uri, original: original, width: width, height: height)
    }
  }
}
