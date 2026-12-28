# AGENTS.md

Granea is a local photo editor for iOS and Android. Editing should stay responsive on low- and mid-range phones. Judge performance on a release build running on a representative device.

## Architecture

| Path | Responsibility |
| --- | --- |
| `apps/mobile` | Expo and React Native app |
| `apps/mobile/src/app/` | Expo Router routes and native stack layout |
| `apps/mobile/src/editor/model.ts` | Pure edit model, adjustments, recipes, and history |
| `apps/mobile/src/editor/presets.ts` and `apps/mobile/src/editor/colombia-looks.ts` | Pure presets and looks. Saved edits store only the preset id, so changing a released value changes them |
| `apps/mobile/src/render/shader.ts` | SkSL source and uniforms shared by preview and export |
| `apps/mobile/src/render/engine.tsx` | Skia preview and offscreen export |
| `apps/mobile/src/library/storage.ts` | Local photo files, previews, library file, and other persisted preferences |
| `apps/mobile/src/library/library-codec.ts` and `apps/mobile/src/editor/edit-codec.ts` | Pure validation, migration, and serialization of persisted data |
| `apps/mobile/src/makeup/face.ts`, `apps/mobile/src/makeup/makeup.ts`, `apps/mobile/src/makeup/makeup-geometry.ts`, and `apps/mobile/src/makeup/makeup-shader.ts` | Pure face landmarks, makeup settings, shapes, and SkSL |
| `apps/mobile/src/camera/develop-queue.ts`, `develop-runner.ts`, and `darkroom-queue.ts` | Pure state of the photos still to develop, the serial runner, and the import of each one |
| `apps/mobile/src/film/` | Simulated films: pure parameters, table generator and halation maths, plus textures and controls. The data has its own license in `NOTICE.md` |
| `apps/mobile/src/masks/` | Local masks: pure list model, codec, SkSL and area maths, plus detection, files, texture, and panel |
| `apps/mobile/src/frames/` | Film borders in millimetres: pure geometry, edge lettering and SkSL, plus the text texture and controls. See [docs/film-frames.md](docs/film-frames.md) |
| `apps/mobile/src/lens/` | Lens blur: pure settings and depth model, map refinement, SkSL passes, scans, and panel. See [ADR 8](docs/adr/0008-lens-blur-from-estimated-depth.md) |
| `apps/mobile/modules/granea-face-landmarks` | On-device face landmark detector (MediaPipe Face Landmarker on Android, Vision on iOS), and the segmentation and depth models |
| `apps/mobile/src/backup` and `apps/mobile/modules/granea-backup` | Backup manifest, merge plan, journaled restore, and the streaming ZIP reader and writer |
| `apps/mobile/modules/granea-photo-encoder` | HEIF encoder and Ultra HDR writer. See [ADR 5](docs/adr/0005-heif-and-hdr-export.md) |
| `apps/mobile/src/widget` and `apps/mobile/modules/granea-widget` | Home screen widget with the latest photos: pure selection and sync, and the native widget. See [docs/widget.md](docs/widget.md) |
| `apps/mobile/src/camera/use-volume-shutter.ts` and `apps/mobile/modules/granea-volume-shutter` | Volume buttons as the shutter: activity keys on Android, `AVCaptureEventInteraction` on iOS 17.2 and later |
| `apps/mobile/src/components/ui/ui.tsx` and `apps/mobile/src/theme/theme.ts` | Shared controls, typography, colors, and styling |
| `apps/mobile/src/components/ui/motion.ts`, `press.tsx`, `haptics.ts`, and `toast.tsx` | Shared durations and easings, touch feedback, haptics, and short messages. Use these instead of a raw `Pressable`, `Vibration`, or local timings |
| `packages/*` | Workspace libraries when shared code is needed |
| `apps/mobile/src/components/ui/tab-header.tsx` and `empty-state.tsx` | The bar on top of every tab, and the notice that fills an empty place. Pushed pages and modals use `Header`, which has the same height |
| `docs/adr` | Architecture decisions |

Use pnpm from the repository root to install dependencies and run workspace scripts. Bun stays the runtime for the mobile test suite. Keep native Expo configuration in the mobile workspace.

### Editing and rendering

- Keep the edit model independent of React Native. Preserve source images and store adjustments separately.
- Use bounded previews while editing. Render exports from the original photo at the requested output size.
- Keep image decoding and pixel processing in native-backed APIs. Reuse allocations on frequently updated rendering paths.
- Keep preview and export on the shared shader. Test changes to geometry, parameters, and color math.
- Preserve photos and saved edits when changing the storage layout. Validate unknown persisted values at the storage boundary.
- The library lives in `granea-library/library.json`, written to a temporary file and then swapped in, with the previous copy kept as a backup. Stored paths are relative to the document directory because iOS can move the app container on update. 3D LUT tables are stored once and referenced from edits.
- Never write the library before it has loaded successfully. A failed read must leave the saved data untouched. Keep the orphan-file sweep conservative: it must never run while preserved copies exist or when it would remove most files. It lists the folder off the JS thread (`library/orphan-sweep.ts`), so it checks the library on screen, restores and preserved copies again after the list, and deletes with no `await` in between.
- Changing the math behind a saved adjustment changes every existing edit. Migrate stored values or keep the old curve.
- To change the persisted format, bump `libraryVersion`, keep decoding every older version, and add a migration test in `apps/mobile/tests/library-codec.test.ts`.
- Define effect sizes relative to the output, such as `min(size.x,size.y)/360.` or normalized coordinates, never in raw output pixels. Seed noise from image coordinates so grain and dust match between preview, tiles, and export. Cover new spatial effects with a preview-versus-export test in `apps/mobile/tests/image-quality.test.ts`.
- Graphics drivers inline a child shader at every sample, so nesting shaders that sample more than once multiplies the program and can freeze the app while it compiles. Build preview and export through `photoStages` in `render/compose.ts`, which turns everything below such a shader into an image. Declare the samples of each step. Costs of spatial layers add up: give new effects a sample count in `spatial-effects.ts` so the layer budget stays accurate.
- Point layers are numbered by their position in `pointEffects`, so add new ones at the end. `grain` and `light-leak` keep their old math for saved photos. New captures use `organic-grain`, and camera lights are the `light-*` layers in `layers/light-shader.ts`.
- A camera light follows the scene. `findLight` (`camera/find-light.ts`) runs on the viewfinder frame and again on the captured photo, so both agree without passing a value between threads. It must stay a continuous function of the pixels. The viewfinder reads pixels a few times per second at most, and `frame-view.ts` maps its uncropped, turned and mirrored frames to the cropped photo.
- The `film-*` layers shrink the photo inside its output, which keeps the ratio of the crop. Place anything drawn on the photo with `filmShare` and `photoArea`, and show `withoutFilm(edit)` in tools that place by touch or measure pixels. See [ADR 7](docs/adr/0007-film-borders.md).
- A `film-stock` layer stores a film id and whole stops, never its table. Saved photos depend on the values in `film/stocks.ts` and on the math of `film-table.ts` and `halation.ts`, so changing them changes those photos. Never show brand names of films. The old `halation` effect and the classic stocks of `camera/film.ts` stay as they are.
- The film glow reads a map whose size depends only on the photo. Build it from the whole image and never from a tile.
- `Edit.cleanup` holds dehaze and noise reduction. They run before makeup, sharpening, grain and layers, whatever the order the user set them in, and only through `photoStages`. Haze is estimated once per photo on the preview (`render/haze-map.ts`), and the export reads the same map. Imported Lightroom values stay in `Edit.develop`, which keeps its own older math.
- Face landmarks are detected once per photo on the preview and stored in `Photo.face`, normalized to the photo. `Edit.makeup` holds only settings, so copied edits and presets carry makeup without carrying a face. Makeup wraps the source photo before every other shader, with sizes in units of the distance between the eyes. See [ADR 2](docs/adr/0002-on-device-face-landmarks-for-makeup.md).
- `Photo.created` is when a photo entered Granea and orders the roll. `Photo.takenAt` is when it was taken: `undefined` until the file has been checked, `null` when it has no date. Read it through `captureDate`. Pass `takenAt` to `importOne` for captures and copies, because encoding drops the metadata. `capture-date.ts` reads only the date tags. Never read the location of a photo.
- Save to the system gallery only through `addToGallery` in `lib/gallery.ts`. It keeps the optional Granea album, whose failure never fails a save. Saving asks only for permission to add photos. Full access is requested on iOS alone, when the user turns the album on, and Android never reads the gallery.
- Local masks live in `Edit.masks`. Shapes are placed on the cropped frame, found and painted areas on the uncropped photo. Area files are signed distances under `granea-photos/masks/`, and only the orphan sweep deletes them. `shareableEdit` drops masks because they belong to one photo. Never change the exposure, contrast, or saturation math of a mask: `local-masks-shader.test.ts` compares it with the released version. See [ADR 3](docs/adr/0003-local-masks.md).
- `Edit.lens` holds the settings of the lens blur and `Photo.depth` the map of one photo. Read the map through `depthOf`, which ignores one measured on other pixels, and pass it to every `PhotoRender` of a library photo. To render from the preview use `fromPreview`, which keeps the map valid. Exports measure a missing map themselves. The passes marked `small` in `photoStages` never exceed a short edge of 960 px, whatever the export size.
- A backup holds the folders in `dataFolders` (`src/backup/manifest.ts`) and the preferences in `readPreferences` (`storage.ts`). Add any new document folder or AsyncStorage key there, or restoring loses it. Photo files go in only when `referencedFiles` lists them. A restore never overwrites or deletes a file before the new library is saved. See [ADR 4](docs/adr/0004-local-backup-and-restore.md).
- The home screen widget shows small copies that `src/widget/widget-sync.ts` renders from previews after each successful save. They are derived data outside the document directory, so they stay out of `dataFolders` and the orphan sweep. Write nothing there while no widget is placed. The iOS extension is built only with `GRANEA_IOS_WIDGET=1`, because CI cannot create its signing credentials.
- Skia caches decoded photos and textures and never frees them on its own. `export-buffer.ts` purges them with the patched `Skia.Surface.purgeCaches()` before the first export, and once exports stop or the app leaves the foreground. Never purge between tiles or photos. Past its cache limit of 256 MB Skia drops the source photo after every tile and decodes it again for the next, so `render/texture-limit.ts` raises the limit for the photos of each export stage and restores it before the finished pixels are copied. Declare any new full-size image a stage reads there. GPU caches belong to one thread, and purging does not touch the one that draws the views.
- JPEG and PNG exports are encoded in rows of tiles by the patched `Skia.Image.MakeRowEncoder`, so the finished photo never exists as a whole. A new export step that needs all of it, as the signature does, adds 4 bytes per pixel to the peak.
- Collage and layout projects live in `granea-collages/`, one JSON per project, and share copies of their photos in `granea-collages/files/`. They never reference library files, so deleting a photo or sweeping the library cannot break them. Pass every new picture through `adoptPicture` before it reaches a board. If `Photo` or `Edit` starts to reference another file, add it to `mapPhotoFiles` in `collage/project-codec.ts`. Saved boards store template and grid positions, so add new templates at the end of `templateSpecs`.
- A press of the shutter is stored in `granea-rolls/queue.*` and frees the shutter. `DevelopProvider` develops those folders one at a time behind every screen, and the folders are the queue, so keep only their names in memory. `developed.json` is written before the photos enter the library, and a folder is deleted only after the saved library lists its photos. Anything that copies or replaces the data folders, or decodes full-size photos in the camera, calls `developer.hold()` first. Undeveloped rolls use the same folder with the id of the roll and never enter this queue.
- Decode photos for display with `useSharedImage` so every view of a preview shares one decoded image. Render lists of photo canvases with a virtualized list.
- `import/import-batch.ts` imports up to three photos at once, but only sequential JPEGs. HEIC, RAW, progressive JPEG, PNG and WebP may hold every pixel in memory, so they run alone, and `importOne` calls `alone` before it decodes a whole photo. Results, failures and dates keep the order in which the photos were picked.
- Grids and small rows draw `photo.thumb ?? photo.preview`. The editor draws the 1280 px preview and exports decode the original. Every file a photo references must be listed in `referencedFiles` so the orphan sweep keeps it.
- The editor canvas keeps one size. `PhotoBox` scales and lifts it when a panel opens, because resizing an Android surface shows black or stale frames. `flight.tsx` carries the photo from its thumbnail to the editor on Android, where an ordinary canvas stands in for the live one.
- Open bundled images through `assetFile`. Android release builds embed them as drawable resources that file and Skia APIs cannot read, and development builds hide this because Metro serves them over HTTP.

### Mobile views

Review mobile view changes against [vercel-composition-patterns](.agents/skills/vercel-composition-patterns/SKILL.md) and [vercel-react-native-skills](.agents/skills/vercel-react-native-skills/SKILL.md). Fix issues found and summarize them in the final report.
A drag inside a scroll view returns `true` from `onResponderGrant`. Otherwise Android hands the touch to the scroll view after a few pixels. Prefer a layout that has nothing to scroll, since a quick drag can be taken before JavaScript answers.
Sheets and dialogs play their own exit. Set `visible` to false and continue in `onDismiss` when another modal follows. Confirm results and offer undo with `showToast`, and keep dialogs for decisions and errors.
Use the existing theme, icon system, and reusable controls. Apply the [React Native performance skill](.agents/skills/react-native-best-practices/SKILL.md) when tuning performance.

## Testing

For each user-visible bug, add an integration regression test and an end-to-end scenario for the affected flow. Record device prerequisites and any unverified coverage in docs/regression-coverage.md.

Run `pnpm run check` from the root. It runs oxlint, workspace type checks, unit tests including the CanvasKit shader tests in `apps/mobile/tests`, and the lint rule tests in `scripts/lint`.
Enable the pre-commit hooks once per clone with `git config core.hooksPath .githooks`.
Use Argent on a supported device to investigate UI and performance issues. Follow the relevant [Argent skill](.agents/skills/) for the task.

## Lint rules

`.oxlintrc.json` encodes recurring mistakes as errors. Each project rule has valid and invalid fixtures in `scripts/lint/rules.test.ts`. When the same kind of bug is fixed twice, add a rule there or a type-level guard, in that order of preference, before writing it down here.

- Model mutually exclusive modes as a discriminated union and handle their transitions together. Keep independent controls separate. `typescript/switch-exhaustiveness-check` checks typed switches. Test transitions between modes, cancellation after the last await, and stale callbacks.
- Sweep orphans only after the exact library snapshot has been committed. Test failed and superseded writes in `apps/mobile/tests/state-transitions.test.ts`.
- `no-floating-promises`: in Expo SDK 58, `File.copy`, `File.move`, and `File.write` return promises. Unawaited calls raced with the code that read the file.
- `no-unsafe-*` and `no-explicit-any` in app source: `JSON.parse`, `require`, and `Array.isArray` on `unknown` produce `any`. Parse into `unknown` and validate with the helpers in `validate.ts`.
- Import boundaries: only `storage.ts` imports AsyncStorage, and the pure core modules listed in the config cannot import React Native, Expo, or Skia, so Bun tests can load them.
- Fonts are imported one weight at a time. The `@expo-google-fonts/*` package root bundles every weight.
- Translation keys passed to `t()` must exist in `localization/copy.ts`. A unit test scans the source for missing keys.
- GitHub Actions are pinned to a commit SHA with the tag in a comment. `scripts/lint/workflows.test.ts` rejects tags and branches.
- Release builds can reach only Nexo (`nexo.evuo.cc`), for error reports and feedback. `plugins/with-release-network.cjs` trusts no certificate for any other host. Granea must keep working without network access. See [ADR 6](docs/adr/0006-error-reports-and-feedback.md).
- Report handled failures with `reportError(area, error)` from `lib/report-error.ts`, next to the dialog or fallback. It skips cancellations and denied permissions. Never put photos, file names, or face data in a report.
- MediaPipe reports usage to Google in two ways. The Java uploader stays out of the Android app: the face landmarks module excludes `com.google.android.datatransport` and replaces it with no-op classes. The native Clearcut client inside `libmediapipe_tasks_jni.so` cannot be removed, so it ships, and only the network configuration of release builds stops it. Release manifests also drop `ACCESS_NETWORK_STATE`. `scripts/lint/androidTelemetry.test.ts` checks the configuration, and `bun scripts/release/check-android-artifact.ts <apk or aab>` checks a built release. Run the second one before changing the MediaPipe version.
- Face detection can fail only in release builds, when R8 removes a class MediaPipe finds by name. After changing the MediaPipe version, the R8 rules, or the face landmarks module, run `pnpm run test:release-face <release apk>` with one Android emulator running. It installs the APK, starts it with the `cc.evuo.granea.faceCheck` extra, and fails unless the app logs landmarks for the bundled portrait.
- React Native touchables and `Vibration` are imported only by `components/ui`. Views use `Press` and `haptic`.
- Long calculations give way with `pause()` from `lib/pause.ts`, and steps that draw on the GPU with `timerPause()`. On Android a `setTimeout` of zero waits for the next frame. `scripts/lint/pauses.test.ts` finds new ones.
- Do not assign `ref.current` during render. Use `useLatest` or a layout effect.

## File size limit

The pre-commit hook rejects staged source files over 20 KB. Split growing files by responsibility. Generated files marked in `.gitattributes`, GitHub workflows, and UI kit components are exempt.

## Commits and pull requests

Use conventional titles of the form `type(scope): summary`. Valid types are `feat`, `fix`, `docs`, `chore`, `refactor`, and `test`.
Prefer a single focused PR. If the change requires a stack, use GitHub stacks and keep each PR independently testable.

## Style guide

- Follow neighboring code and use established types and helpers.
- Keep validation at the boundary and pass typed values inward.
- Prefer type inference, early returns, `const`, and simple control flow. Avoid `any`.
- Import workspace packages by package name. Use named imports and top-level type imports. Reserve namespace imports for third-party libraries documented that way.
- Defer loading heavy modules until needed.
- Extract helpers when their names clarify a complex step or when they are reusable.
- Keep comments for platform constraints, compatibility quirks, and other reasons the code cannot express.
