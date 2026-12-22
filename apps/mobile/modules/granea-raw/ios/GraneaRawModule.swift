import ExpoModulesCore

public class GraneaRawModule: Module {
  // A serial queue keeps two photos from being developed, and held in memory, at once.
  private let queue = DispatchQueue(label: "cc.evuo.granea.raw", qos: .userInitiated)

  public func definition() -> ModuleDefinition {
    Name("GraneaRaw")
    AsyncFunction("develop") { (inputUri: String, outputUri: String) -> [String: Int] in
      do {
        return try developRaw(inputUri, to: outputUri)
      } catch let failure as RawFailure {
        throw Exception(name: "RawFailure", description: "RAW development failed", code: failure.rawValue)
      }
    }.runOnQueue(queue)
  }
}
