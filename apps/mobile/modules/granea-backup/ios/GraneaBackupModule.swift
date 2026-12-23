import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

public class GraneaBackupModule: Module {
  private let queue = DispatchQueue(label: "cc.evuo.granea.backup", qos: .userInitiated)
  private let cancellation = Cancellation()
  private var picking: (promise: Promise, delegate: PickerDelegate)?

  public func definition() -> ModuleDefinition {
    Name("GraneaBackup")
    Events("onProgress")

    AsyncFunction("chooseArchive") { (promise: Promise) in
      self.present(UIDocumentPickerViewController(forOpeningContentTypes: [.item], asCopy: false), promise)
    }.runOnQueue(.main)

    /// Moves a finished backup out of the app, to the place the user picks.
    AsyncFunction("handOver") { (archive: URL, promise: Promise) in
      self.present(UIDocumentPickerViewController(forExporting: [archive], asCopy: false), promise)
    }.runOnQueue(.main)

    AsyncFunction("list") { (folders: [String]) -> [[String: Any]] in
      try self.coded { try self.documents().list(folders).map { ["path": $0.path, "size": Double($0.size)] } }
    }.runOnQueue(queue)
    AsyncFunction("move") { (from: [String], to: [String], replace: Bool) in
      try self.coded { try self.documents().move(from: from, to: to, replace: replace) }
    }.runOnQueue(queue)
    AsyncFunction("remove") { (paths: [String]) in
      try self.coded { try self.documents().remove(paths) }
    }.runOnQueue(queue)
    AsyncFunction("identical") { (first: String, second: String) -> Bool in
      try self.coded { try self.documents().identical(first, second) }
    }.runOnQueue(queue)

    AsyncFunction("readManifest") { (archive: URL) -> String in
      try self.coded { try self.reading(archive, BackupArchive.readManifest) }
    }.runOnQueue(queue)
    AsyncFunction("write") { (destination: URL, paths: [String], sizes: [Double]) in
      try self.coded {
        let generated = BackupFiles(root: try self.folder(.cachesDirectory).appendingPathComponent("granea-backup", isDirectory: true))
        let documents = try self.documents()
        let files = try self.expected(paths, sizes).map { ($0, try ($0.path.contains("/") ? documents : generated).file($0.path)) }
        self.awake(true)
        defer { self.awake(false) }
        do {
          try BackupArchive.write(to: destination, files: files, cancellation: self.cancellation, progress: self.progress())
        } catch {
          try? FileManager.default.removeItem(at: destination)
          throw error
        }
      }
    }.runOnQueue(queue)
    AsyncFunction("extract") { (archive: URL, folder: String, paths: [String], sizes: [Double]) in
      try self.coded {
        let root = try self.documents().file(folder)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        // A second copy of every photo should not travel to iCloud with the device backup.
        var staging = root
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? staging.setResourceValues(values)
        let files = try self.expected(paths, sizes)
        self.awake(true)
        defer { self.awake(false) }
        try self.reading(archive) {
          try BackupArchive.extract($0, to: root, expected: files, cancellation: self.cancellation, progress: self.progress())
        }
      }
    }.runOnQueue(queue)
    // Synchronous, so a request is never queued behind the work it stops.
    Function("cancel") { self.cancellation.set(true) }
    Function("begin") { self.cancellation.set(false) }
  }

  private func present(_ picker: UIDocumentPickerViewController, _ promise: Promise) {
    guard picking == nil, let controller = appContext?.utilities?.currentViewController() else {
      promise.reject("ERR_BACKUP_PICKER", "No file picker is available")
      return
    }
    let delegate = PickerDelegate { [weak self] url in
      self?.picking = nil
      if let url { promise.resolve(url.absoluteString) } else { promise.resolve() }
    }
    picking = (promise, delegate)
    picker.delegate = delegate
    picker.presentationController?.delegate = delegate
    if let popover = picker.popoverPresentationController {
      popover.sourceView = controller.view
      popover.sourceRect = CGRect(x: controller.view.bounds.midX, y: controller.view.bounds.maxY, width: 0, height: 0)
    }
    controller.present(picker, animated: true)
  }

  private func folder(_ directory: FileManager.SearchPathDirectory) throws -> URL {
    guard let url = FileManager.default.urls(for: directory, in: .userDomainMask).first else { throw BackupError.access }
    return url
  }
  private func documents() throws -> BackupFiles { BackupFiles(root: try folder(.documentDirectory)) }

  /// Files outside the app need its permission, and those in iCloud may have to be downloaded first.
  private func reading<T>(_ archive: URL, _ read: (URL) throws -> T) throws -> T {
    let scoped = archive.startAccessingSecurityScopedResource()
    defer { if scoped { archive.stopAccessingSecurityScopedResource() } }
    var result: Result<T, Error>?
    var failure: NSError?
    NSFileCoordinator().coordinate(readingItemAt: archive, options: .withoutChanges, error: &failure) { url in
      result = Result { try read(url) }
    }
    if let failure { throw failure }
    guard let result else { throw BackupError.access }
    return try result.get()
  }

  private func expected(_ paths: [String], _ sizes: [Double]) throws -> [ArchiveFile] {
    guard paths.count == sizes.count else { throw BackupError.changed }
    return try zip(paths, sizes).map { path, size in
      guard let bytes = Int64(exactly: size), bytes >= 0 else { throw BackupError.damaged }
      return ArchiveFile(path: path, size: bytes)
    }
  }

  /// At most ten events a second, however small the files are.
  private func progress() -> (Int64) -> Void {
    var last = DispatchTime.now().uptimeNanoseconds
    return { [weak self] bytes in
      let now = DispatchTime.now().uptimeNanoseconds
      guard now - last > 100_000_000 else { return }
      last = now
      self?.sendEvent("onProgress", ["bytes": Double(bytes)])
    }
  }

  /// iOS suspends the app when the screen locks, so it stays on during a long copy.
  private func awake(_ on: Bool) {
    DispatchQueue.main.async { UIApplication.shared.isIdleTimerDisabled = on }
  }

  private func coded<T>(_ run: () throws -> T) throws -> T {
    do {
      return try run()
    } catch let error as BackupError {
      throw Exception(name: "BackupException", description: error.code, code: error.code)
    } catch {
      let failure = error as NSError
      let underlying = failure.userInfo[NSUnderlyingErrorKey] as? NSError
      let full = failure.code == NSFileWriteOutOfSpaceError
        || [failure, underlying].contains { $0?.domain == NSPOSIXErrorDomain && $0?.code == Int(ENOSPC) }
      throw Exception(name: "BackupException", description: failure.localizedDescription, code: full ? "ERR_BACKUP_SPACE" : "ERR_BACKUP_ACCESS")
    }
  }
}

private final class PickerDelegate: NSObject, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
  private var finish: ((URL?) -> Void)?
  init(_ finish: @escaping (URL?) -> Void) { self.finish = finish }
  private func done(_ url: URL?) {
    finish?(url)
    finish = nil
  }
  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { done(urls.first) }
  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { done(nil) }
  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { done(nil) }
}
