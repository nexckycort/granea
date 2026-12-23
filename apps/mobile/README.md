# Granea mobile

Granea is an original photo editor by evuo for iOS and Android. It works locally and provides free editing without accounts, ads, or watermarks.

## Run the app

Install Node.js 24, pnpm 12, and Bun 1.5.0, plus Android Studio or Xcode for native builds. Run the following from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm start
pnpm android
```

On macOS, use `pnpm ios` to build for iOS. The Expo development server also works with a version of Expo Go that supports the app's SDK and native modules.

Granea asks for camera and photo permissions when needed. Import a photo from your device or use the sample photos available in the empty library.

## Editor features

- Local library with albums, favorites, and batch actions. Import photos from the device picker, files, or camera.
- Skia preview with film looks and a neutral option, plus adjustable filter intensity.
- Exposure, contrast, highlights, shadows, whites, blacks, temperature, tint, vibrance, saturation, and eight-band HSL.
- Five-point RGB and per-channel curves with three presets.
- Clarity, sharpness, blur, grain, fade, and vignette.
- Centered crop by aspect ratio, rotation, horizontal flip, straightening, and basic perspective adjustment.
- Manual radial, gradient, and circular point masks.
- Before-and-after comparison, edit history, undo, and redo.
- Built-in and custom recipes, with batch application.
- JPEG, PNG and, where the device can encode it, HEIF export at the original size or with a 2,048 or 1,280 pixel limit. JPEG and HEIF quality is configurable.
- On Android 14 or later, JPEG exports can keep the HDR of Ultra HDR photos after cropping, rotating or small adjustments.

## Rendering and storage

| Path | Responsibility |
| --- | --- |
| `src/app/` | Expo Router routes and native stack. Feature modules own their state and screens. |
| `src/editor/editor.tsx` | Interactive editor and tools |
| `src/editor/model.ts` | Edit parameters, looks, history, and recipes |
| `src/render/shader.ts` | Shared SkSL shader, geometry, and uniforms |
| `src/render/engine.tsx` | Skia preview and offscreen export |
| `src/library/storage.ts` | Photos and previews in app-private storage, metadata and recipes in AsyncStorage |
| `src/components/ui/ui.tsx` and `src/theme/theme.ts` | Shared components and visual tokens |
| `tests/` | Edit model and CanvasKit pixel tests |

The editor stores parameters separately from the original image. It limits previews to 1,280 pixels on the longest side and processes the source image again during export. Original-size exports are capped at 36 megapixels to limit memory use.

The dark interface uses Instrument Serif, Inter, and Lucide icons. The five mockups in `design/` informed the React Native UI and provided small sample image crops.

## Checks

Run the workspace checks from the repository root.

```sh
pnpm run check
```

Run the Expo checks from this workspace.

```sh
pnpm run doctor
pnpm exec expo install --check
pnpm exec expo export --platform android --platform ios
```

CanvasKit tests check pixel output deterministically. Measure performance on an Android or iOS release build.

## Format support

Granea exports JPEG, HEIF and PNG. The import path can normalize HEIC to JPEG when the operating system decodes it. Granea supports English and Spanish. It follows the preferred supported language in your device settings. On Android and iOS versions with per-app language settings, you can change Granea’s language there.

## License

Granea's code uses the [MIT license](LICENSE). Dependencies, fonts, and design assets retain their respective licenses.
