import ExpoModulesCore

/// Mirrors `DevelopOptions` in `src/raw/raw-module.ts`. Without a temperature the camera's white balance applies.
struct DevelopOptions: Record {
  @Field var exposure: Double = 0
  @Field var temperature: Double?
  @Field var tint: Double = 0
  @Field var maxSide: Int = 0
}

public class GraneaRawModule: Module {
  // A serial queue keeps two photos from being developed, and held in memory, at once.
  private let queue = DispatchQueue(label: "cc.evuo.granea.raw", qos: .userInitiated)

  public func definition() -> ModuleDefinition {
    Name("GraneaRaw")
    AsyncFunction("develop") { (inputUri: String, outputUri: String, options: DevelopOptions) -> [String: Double] in
      do {
        return try developRaw(inputUri, to: outputUri, settings: RawSettings(
          exposure: options.exposure,
          balance: options.temperature.map { ($0, options.tint) },
          maxSide: options.maxSide
        ))
      } catch let failure as RawFailure {
        throw Exception(name: "RawFailure", description: "RAW development failed", code: failure.rawValue)
      }
    }.runOnQueue(queue)
  }
}
