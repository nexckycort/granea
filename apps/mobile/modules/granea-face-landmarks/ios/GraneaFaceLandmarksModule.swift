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
  }
}
