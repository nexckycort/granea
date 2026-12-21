import ExpoModulesCore
import Foundation

public class GraneaFaceLandmarksModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GraneaFaceLandmarks")
    AsyncFunction("detect") { (uri: String) -> [String: Any] in
      try detectGraneaFaces(uri)
    }
  }
}
