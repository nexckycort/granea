import AVKit
import ExpoModulesCore

public class GraneaVolumeShutterModule: Module {
  private var interaction: UIInteraction?

  public func definition() -> ModuleDefinition {
    Name("GraneaVolumeShutter")
    Events("onPress")
    OnStartObserving("onPress") { [weak self] in
      DispatchQueue.main.async { self?.attach() }
    }
    OnStopObserving("onPress") { [weak self] in
      DispatchQueue.main.async { self?.detach() }
    }
    OnDestroy {
      // Holds the module until its interaction is gone.
      DispatchQueue.main.async { self.detach() }
    }
  }

  /// The system sends the buttons here only while a capture session runs. Before iOS 17.2 there is no
  /// supported way to receive them, and they keep changing the volume.
  private func attach() {
    guard #available(iOS 17.2, *) else { return }
    detach()
    guard let view = appContext?.utilities?.currentViewController()?.view else { return }
    // One handler covers both volume buttons and the Camera Control.
    let interaction = AVCaptureEventInteraction { [weak self] event in
      if event.phase == .ended { self?.sendEvent("onPress") }
    }
    view.addInteraction(interaction)
    self.interaction = interaction
  }

  private func detach() {
    guard let interaction else { return }
    interaction.view?.removeInteraction(interaction)
    self.interaction = nil
  }
}
