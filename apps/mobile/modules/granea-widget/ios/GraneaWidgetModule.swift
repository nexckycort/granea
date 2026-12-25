import ExpoModulesCore
import Foundation
import WidgetKit

public class GraneaWidgetModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GraneaWidget")
    // iOS does not tell the app that a widget was added. JavaScript looks again whenever Granea comes to the front.
    Events("onChange")

    AsyncFunction("isInstalled") { (promise: Promise) in
      guard WidgetFiles() != nil else {
        promise.resolve(false)
        return
      }
      WidgetCenter.shared.getCurrentConfigurations { result in
        switch result {
        case .success(let widgets): promise.resolve(widgets.contains { $0.kind == WidgetFiles.kind })
        // Answering false here would delete the photos of a widget that is still there.
        case .failure(let error): promise.reject("ERR_WIDGET", error.localizedDescription)
        }
      }
    }

    AsyncFunction("read") { () -> String? in
      guard let manifest = WidgetFiles()?.read() else { return nil }
      return String(data: try JSONEncoder().encode(manifest), encoding: .utf8)
    }

    AsyncFunction("publish") { (manifest: String, names: [String], uris: [String]) -> Bool in
      guard let files = WidgetFiles() else { return false }
      try files.publish(manifest, names: names, sources: try uris.map(Self.cacheFile))
      WidgetCenter.shared.reloadTimelines(ofKind: WidgetFiles.kind)
      return true
    }

    AsyncFunction("clear") { () -> Void in
      guard let files = WidgetFiles() else { return }
      try files.clear()
    }

    // Only the user can add a widget on iOS.
    Function("canPin") { () -> Bool in false }
    Function("pin") { () -> Bool in false }
  }

  /// Moving a file deletes it from where it was, so only renders waiting in the cache are accepted.
  private static func cacheFile(_ uri: String) throws -> URL {
    guard let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first,
          let url = URL(string: uri), url.isFileURL,
          url.resolvingSymlinksInPath().path.hasPrefix(cache.resolvingSymlinksInPath().path + "/") else {
      throw CocoaError(.fileReadInvalidFileName)
    }
    return url
  }
}
