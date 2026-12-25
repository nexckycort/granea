import SwiftUI
import WidgetKit

private let surface = Color(red: 27 / 255, green: 26 / 255, blue: 24 / 255)
private let ink = Color(red: 245 / 255, green: 240 / 255, blue: 233 / 255)
private let amber = Color(red: 1, green: 180 / 255, blue: 92 / 255)

@main
struct PhotoWidget: Widget {
  var body: some WidgetConfiguration {
    let texts = WidgetTexts.system
    return StaticConfiguration(kind: WidgetFiles.kind, provider: PhotoProvider()) { entry in
      PhotoWidgetView(entry: entry)
    }
    .configurationDisplayName(texts.name)
    .description(texts.description)
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    .contentMarginsDisabled()
  }
}

struct PhotoWidgetView: View {
  let entry: PhotoEntry
  @Environment(\.displayScale) private var displayScale

  var body: some View {
    content
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .widgetSurface()
      .widgetURL(entry.link)
  }

  @ViewBuilder private var content: some View {
    if let photo = entry.photo, let image = photo.image(covering: entry.size, scale: displayScale) {
      Color.clear
        .overlay(Image(decorative: image, scale: displayScale).resizable().scaledToFill())
        .clipped()
        .accessibilityElement()
        .accessibilityLabel(Text(entry.texts.photo(photo.number, of: photo.total)))
        .accessibilityAddTraits(.isImage)
    } else {
      VStack(spacing: 8) {
        Image(systemName: "camera").font(.title2).foregroundColor(amber).accessibilityHidden(true)
        Text(entry.isWritten ? entry.texts.shoot : entry.texts.open)
          .font(.footnote)
          .foregroundColor(ink)
          .multilineTextAlignment(.center)
      }
      .padding(14)
    }
  }
}

private extension View {
  @ViewBuilder func widgetSurface() -> some View {
    if #available(iOS 17.0, *) {
      containerBackground(surface, for: .widget)
    } else {
      background(surface)
    }
  }
}
