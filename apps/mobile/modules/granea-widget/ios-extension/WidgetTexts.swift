import Foundation

/// The widget speaks the language chosen inside Granea, which can differ from the one of the phone.
struct WidgetTexts {
  private let spanish: Bool

  init(language: String) {
    spanish = language.hasPrefix("es")
  }

  static var system: WidgetTexts {
    let known = Locale.preferredLanguages.first { $0.hasPrefix("es") || $0.hasPrefix("en") }
    return WidgetTexts(language: known ?? "en")
  }

  var name: String { spanish ? "Últimas fotos" : "Latest photos" }
  var description: String {
    spanish ? "Tus 12 fotos más recientes de Granea, una tras otra." : "Your 12 latest Granea photos, one after another."
  }
  var open: String { spanish ? "Abre Granea para ver aquí tus últimas fotos" : "Open Granea to see your latest photos here" }
  var shoot: String { spanish ? "Haz una foto y aparecerá aquí" : "Take a photo and it will appear here" }

  func photo(_ number: Int, of total: Int) -> String {
    spanish ? "Foto de Granea \(number) de \(total)" : "Granea photo \(number) of \(total)"
  }
}
