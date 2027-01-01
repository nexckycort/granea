# Regression coverage through build 17

Android needs an unlocked, onboarded Spanish QA phone with camera permission, Retrato.jpg and 2× rear zoom. Start on Fotos. Set AGENT_DEVICE to the bound executable. Run flows separately.

```sh
node scripts/e2e/android-library-back.mjs
node scripts/e2e/android-camera.mjs
node scripts/e2e/android-camera-link.mjs
node scripts/e2e/android-guides.mjs
# Single-shot mode, non-private scene, at least one previous capture. Leaves a new photo in the test library.
node scripts/e2e/android-capture.mjs
# Two distinct night shots. Check shadow detail against the export on a release device (pending).
node scripts/e2e/android-capture-quality.mjs
node scripts/e2e/android-makeup.mjs
# Needs a fresh install with only the samples, and camera permission not granted yet.
node scripts/e2e/android-tabs.mjs
# Closes and reopens the app through granea://camera.
node scripts/e2e/android-camera-link.mjs
# Needs Ciudad.jpg unedited, or another sample named in GRANEA_PHOTO.
node scripts/e2e/android-ux.mjs
# No earlier collage made from the Protagonista template. Saves one JPG to the gallery.
node scripts/e2e/android-collage-projects.mjs
# Import the two dated photos described in the script first. Saves several pages to the gallery.
node scripts/e2e/android-year-review.mjs
node scripts/e2e/android-cleanup.mjs
# Also needs Pared.png, described in android-sky.mjs. Both photos must have no masks.
node scripts/e2e/android-masks.mjs
# Needs the Play Store. Opens the store page and returns, without rating.
node scripts/e2e/android-store-page.mjs
node scripts/e2e/android-language.mjs
# Import a 12 MP photo and stack several effects on it first. Saves several copies to the gallery.
GRANEA_PHOTO=photo.jpg ANDROID_SERIAL=serial node scripts/e2e/android-export-memory.mjs
# Any JPEG. Adds it to the gallery of the phone and leaves three copies in the test library.
GRANEA_JPEG=photo.jpg ANDROID_SERIAL=serial node scripts/e2e/android-receive.mjs
# Saves the photo and its copy to the gallery. Use GRANEA_LIMIT_MP=36 on a phone with 4 GB or less.
GRANEA_JPEG=photo.jpg GRANEA_SIZE=6144x8192 ANDROID_SERIAL=serial node scripts/e2e/android-export-original.mjs
# Deletes all data of the app. Only for a QA phone or an isolated QA build (GRANEA_PACKAGE).
GRANEA_CLEAR_DATA=yes ANDROID_SERIAL=serial node scripts/e2e/android-backup.mjs
# A build with a Nexo development key (EXPO_PUBLIC_NEXO_KEY). Sends one message to that environment.
node scripts/e2e/android-feedback.mjs
# Only an emulator that allows adb root. Leaves the library as it was.
ANDROID_SERIAL=serial node scripts/e2e/android-stale-cache.mjs
# Android 14 or later. Import the Ultra HDR photo that make-ultra-hdr.mjs writes, without edits or signature. Saves three copies to the gallery.
node scripts/e2e/make-ultra-hdr.mjs photo.jpg ultra-hdr.jpg
GRANEA_PHOTO=ultra-hdr.jpg ANDROID_SERIAL=serial node scripts/e2e/android-export-formats.mjs
```

These are opt-in device checks. The normal CI test command runs the component and model tests without operating a phone. A passing UI selection does not prove visual fidelity.

Scope: all 24 commits titled `fix` on main through a426d49, plus the build 17 device incidents and release landmark check. “Partial” means the test covers a related contract but cannot detect the full incident.

| Incident | Integration coverage | E2E coverage | Remaining gap |
| --- | --- | --- | --- |
| Inactive camera on open, build 17 | LivePhotoCamera with mocked native outputs, zoom and exposure | android-camera.mjs passed after local fix, failed before | EV on a physical camera |
| iPhone front preview upside down | tools/frame-orientation-integration.mjs, orientations of each system | Missing. Simulators have no camera | iPhone preview, saved photo and tap to focus |
| iPhone shutter disabled after switching cameras | camera-integration.mjs, no start event. Photo booth untested | Missing. Needs an iPhone | Several shots after switching, also in the booth |
| Photo kept its small size after a panel closed, last frame of a drag lost | skia-redraw.test.ts compiles the redraw methods of the installed Skia and fails without the patch | android-panel-resize.mjs passed 40 rounds on Xiaomi 2107113SG with the patch. An instrumented release build on Xiaomi 2107113SG with a forced delay kept the old size 8 of 8 times without the patch and 0 of 8 with it | Too rare to reproduce reliably at natural timing. Last frame of a drag has no scenario. Repeat on iOS |
| First makeup look or lipstick #58 | CanvasKit pixel rendering in image-quality.test.ts | android-makeup.mjs passed on Xiaomi 2107113SG | Repeat on 14T Pro GPU |
| Release landmark detection with R8 | releaseFaceCheck.test.ts checks wiring | test:release-face on release emulator | Separate from routine CI |
| Camera return #71 | Partial. CameraScreen passes the captured photo to editing with routing mocked | android-capture.mjs passed on Xiaomi 2107113SG | Repeat on iOS |
| Failures on other phones were invisible, and there was no way to ask for a feature | diagnostics.test.ts runs the installed Nexo SDK and checks what leaves the phone: areas, removed file names, no identifier, and the limit per failure. androidTelemetry.test.ts checks the network configuration and the artifact check | android-feedback.mjs passed on an Android 37 emulator with a release build. A temporary probe in that build reached Nexo and was refused by play.googleapis.com, another HTTPS host and a cleartext one | iOS, a render failure on a device, and MediaPipe's own reporter against the blocked network |
| App Review 5.1.1(iv): the button before the camera request said “Allow camera access” | camera-permission-integration.mjs renders the step in Spanish and English, answers yes and no, and checks that every camera screen uses it | Missing. device.mjs needs the camera permission granted | Fresh install on iPhone and iPad: camera, photo booth and QR scanner |
| Android native buffers and portable shaders #17 | Partial. CanvasKit shader tests | Partial. Camera preview opens on device | Buffer stability and pixel fidelity |
| Library upgrade #26 | Partial. library-codec.test.ts validates migrations | Missing | Upgrade a populated installation |
| Saved HSL #50 | develop-shader.test.ts | Missing | Reopen an older edit on device |
| Editor controls #28 | Partial. layer-grading and shader tests | Missing | Compare editor selections to exported pixels |
| Translation #18 | Partial. Localization keys and coverage | Missing | Inspect rendered copy in both locales |
| Import placement #35, sample clarity #36, icons #20 and #69, privacy link 5f77f45 | Missing for the reported layout, assets and navigation | Missing | Physical screen checks |
| Landing #41, #43, #44, #45 | Missing. Type checks cannot detect stale copy or images | Missing | Browser content and image checks |
| Missing Expo modules #54, Play auth #57, independent delivery #68 | Partial. workflows.test.ts checks wiring and release validates artifacts | Live delivery only | Expired credentials and simultaneous Play edits |
| CI setup 9f0450b, 9c7e533, ff0048e, 70401b6 | Partial. Existing workflow runs exercise installation and build | No isolated reproduction | Cold caches and constrained runners |
| Collage or layout lost on leaving, on a crash or when Android closes the app | collage-projects.test.ts runs the real storage: it reopens a project after its library photo and the cache are gone, and covers a full disk, a cut write, a newer format, duplicates and cleanup. collage-autosave.test.ts covers timing. collage-project-codec.test.ts covers a moved container and damaged data. The screen itself is not rendered in tests | android-collage-projects.mjs passed on an Android 37 emulator with a release build, with a 3240 × 4320 export | Memory of a 3x export on a low-end phone. Layout projects, photos picked from the device, a full disk and iOS have no scenario. Edits inside the open photo editor are saved only after Listo |
| Blurry collage export, fixed at 1080 px wide | collage-projects.test.ts renders pages with CanvasKit at 1x and 2x and compares borders, seams and size, and forces a failed surface. collage-resolution.test.ts covers limits. The photo renderer is replaced | android-collage-projects.mjs exports at 3x. Not run on a device | Sharpness, time and peak memory at 2x and 3x on a phone with 4 GB or less. Android can close the app instead of refusing the memory, and the fallback cannot catch that |
| Collage template list with 16 templates | collage-templates.test.ts checks bounds, cuts and saved positions | Missing | Scrolling and memory on a low-end phone, large text and small screens |
| Memories grouped by import date instead of capture date | capture-date.test.ts reads EXIF dates from synthetic JPEG, PNG, WebP, HEIC, DNG, CR3 and RAF files, with offsets and in several time zones. tools/capture-date-integration.mjs imports, captures, copies and backfills through the real import code with a fake file system and encoder | android-year-review.mjs passed on an Android 37 emulator with a release build, with two JPEG photos received from another app | Files from real phones and cameras, the picker on both systems, CR2 and compressed RAW, a real HEIC, the backfill time of a library with thousands of photos |
| Year in review pages | year-review.test.ts checks the selection and layout with 0 to 5,000 photos. tools/year-save-integration.mjs paints and saves pages with the web build of Skia, and checks cancelling, a full phone and denied permission. Photo rendering is mocked | android-year-review.mjs passed on an Android 37 emulator with a release build. It found that the confirmation was hidden behind the screen | Memory and time of a full export of 36 originals on a low-end phone, gallery order, preview against export on a device, TalkBack, large text, small screens and iOS |
| Name sheet hidden behind the Android keyboard | Missing. Bun cannot measure the keyboard | Checked by hand on an Android 37 emulator with Gboard: the keyboard opens on its own and the sheet stays above it | iOS, and a scripted flow |
| Tool tiles with the label against the bottom edge | Missing for layout | Checked by hand on an Android 37 emulator | iOS and large text |
| Photo flashed at its final size, with black frames, when a panel opened or closed | zoom.test.ts covers the zoom that shares the fixed canvas. Partial: Bun cannot draw an Android surface | android-panel-resize.mjs passed on an Android 37 emulator, debug and release builds, and on a Xiaomi 2107113SG with Android 14, release build. The frames were also inspected in screen recordings | iOS |
| Drag of a curve point, a control point or a layer taken over by the scroll view after a few pixels, Android | Missing. Bun has no native scroll view | android-ux.mjs for the curve and android-selective.mjs for control points passed on an Android 37 emulator, debug and release builds, and on a Xiaomi 2107113SG with Android 14, release build. A curve drag failed before the fix. Layers checked by hand | iOS |
| Adjustments lost by tapping ✕ in a panel | feedback.test.ts covers the toast and its action | android-ux.mjs passed on an Android 37 emulator, debug and release builds, and on a Xiaomi 2107113SG with Android 14, release build | iOS |
| Photo opening from its thumbnail and returning to it (Android) | framing.test.ts checks that it takes off covering its thumbnail and lands in place under an open panel. photo-tile.test.ts checks the reported origin | android-ux.mjs checks that the roll keeps its place. The flight was inspected in recordings on an Android 37 emulator, debug and release builds. On a Xiaomi 2107113SG, release build, 9 to 10% of the frames were janky while opening and at most 9% while leaving | A low-end phone. iOS uses the native transition |
| Sheets that play their exit, and the next modal after them | modal-gate.test.ts | android-dialog.mjs passed for multiple photos on Xiaomi Android 14. Single-photo cancellation needs the Spanish sample roll and remains unverified on Android and iOS | iOS, where a modal presented too early is dropped |
| Framing a collage photo with the fingers | framing.test.ts | Checked by hand on an Android 37 emulator in Layout | Collages with rotated prints, and iOS |
| Camera opened as a page instead of a tab, and its permission button floated over an empty screen | library-back.test.ts for the tab and Back. camera-integration.test.ts for the notice, the request and the way to the settings | android-tabs.mjs passed on an Android 37 emulator, release build. Granting the permission, android-capture.mjs, android-camera-catalog.mjs and android-camera-link.mjs passed there too. android-camera.mjs needs a 2× lens and was not completed | iOS, and denying the permission twice on a device |
| Bundled sample photos shown as memories | memories.test.ts, and library-samples.test.ts for libraries saved before samples were marked | android-tabs.mjs passed on an Android 37 emulator, release build | Upgrade of a populated installation, and iOS |
| Outline of the camera plate changed with every camera | Missing. Bun does not lay out views | Checked by hand on an Android 37 emulator | iOS |
| First tap on ✕ in Explorar cámaras only hid the keyboard, and the decades were cut in half above it | camera-integration.test.ts checks that the deck lets taps through. Missing for the layout | android-camera-catalog.mjs failed before the fix and passed after it on a Xiaomi 2107113SG with Android 14, release build | iOS |
| Page buttons of the year in review hidden below the page | Missing. Bun does not lay out views | android-year-review.mjs failed before the fix and passed after it on a Xiaomi 2107113SG with Android 14, release build | iOS and small screens |
| Dehaze and noise reduction (new) | cleanup.test.ts renders the app's own stages with CanvasKit: identity, noise and edge, sharpening order, halo, neutral greys, crops, and preview against a 3× export. cleanup-data.test.ts covers the library, presets, QR, paste and Lightroom. detail-panel.test.ts drives the panel | android-cleanup.mjs passed on an Android 37 emulator with a release build | Shader compilation and slider speed on Adreno and Mali, the preview while its haze map is built, a 12 MP export and its memory, iOS, and the panel with large text |
| Several local masks per photo, with subject, sky and background | local-masks.test.ts covers migration from versions 10 and 11, files, sharing and strokes. local-masks-shader.test.ts compares pixels with the released single mask. local-masks-render.test.ts runs the engine over CanvasKit and compares the staged preview with a tiled export in six framings. mask-session.test.ts covers cancelled and replaced detections | android-masks.mjs passed on an Android 37 emulator with a release build: subject, background, a stroke, undo and a photo without a subject | Saving and reopening a detected mask, the sky mask, GPU compile and frame time of the mask variants, memory with six areas, upgrading a populated library, small screens with large text, screen readers, and all of iOS |
| Backup and restore, new feature | backup.test.ts covers the manifest, path safety and merge rules. backup-restore.test.ts restores real files into every kind of data, and kills the process after each change to the disk, during the restore and during the next launches. modules/granea-backup/android/check-archive.sh and check-swift.sh check the ZIP code on Linux, including 4.6 GB archives with 66,000 files on a 64 MB heap, damaged and hostile archives, and backups exchanged between Kotlin and Swift | android-backup.mjs passed on an Android 37 emulator with a release build, with nine photos and 4.9 MB in Downloads | Progress, cancellation from the screen, speed and memory with several GB, an SD card or cloud drive as destination, and large text. The Android module compiles for release. GraneaBackupModule.swift, with the iOS pickers, security-scoped and iCloud files, has not been compiled |
| Storage grew with temporary copies of every picked photo, HEIC photos converted at quality 100 and full-size PNG copies | picked-files.test.ts checks which files are deleted and which never are. tools/incoming-integration.mjs runs an import from the picker, with one damaged photo. tools/capture-date-integration.mjs checks the quality of a converted HEIC | android-stale-cache.mjs passed on an Android 36 emulator with a release build. By hand there: importing four 12 MP photos freed the 10.5 MB of copies and kept the originals byte for byte, and a flattened copy took 0.44 MB instead of 2.05 MB as PNG | iOS, a real HEIC, and the camera, collage, preset, LUT and QR pickers on a device |
| Idioma opened the system settings, with no language to choose up to Android 12 | language.test.ts: choosing, reopening, damaged value, failed save and backups | android-language.mjs passed on an Android 37 emulator, release build | iOS and Android 12 or earlier |
| Store rating dialog and the Valorar Granea row | review.test.ts covers the policy and stored state, and runs the export hook with a fake store: no request on the first day, after an error, while the result is open, or twice for one version | android-store-page.mjs opens the store page from About. Passed on an Android 37 emulator with a release build | The dialogs themselves. Google Play shows one only to builds installed from Play, and Apple shows none in TestFlight. Neither reports whether it appeared. Not run on iOS |

[Received photos](received-photos-coverage.md) lists what was checked when other apps share photos with Granea.

For every new user-visible regression, reproduce the failure in a device flow and add a focused integration test. Record which checks were actually run. Never run a live store submission as a routine test.

Other rows: [camera, lights, looks, photo details, album, widget and lens](regression-coverage-camera.md), [export size, memory, HEIF and HDR](regression-coverage-export.md), [painted masks](regression-coverage-masks.md), and [retouch](regression-coverage-retouch.md).

### Unified Collages and 2026 Recap

The Collages tab opens templates directly. `template-route.test.ts` checks all templates and four-photo grids at every ratio. Device verification is pending. Run `android-collage-projects.mjs` on an onboarded Spanish Android install with Retrato.jpg and gallery save permission. Check Recientes after saving, swipe below the canvas and undo an added page. Verify the last grid repeats without photos. On both platforms verify Recuerdos in the header and Recorte, Película and Efectos in the photo editor.

Bun covers chronological placement, page-specific grids, resizing, project reload, reserve files and CanvasKit export of all three pages with empty months. Device flows below remain unverified. Use an installed iOS or Android app, camera and gallery access, two legacy projects (Layout and Collages), edited library photos and enough device photos for a thirteen-photo selection.

1. Combine both sources, remove and reorder photos, then browse all five categories and sizes. Start Recap and exchange a spare with January. Select Intercambiar and drag January to February. Check that the labels stay put. Undo, redo, rotate a frame and reopen the saved project.
2. Open the banner, fill one month and try both choices in the incomplete export warning. Check three ordered images with labels and no plus buttons.
3. Reopen each legacy project. Add a grid, a strip and a free page. Take four shots, retake one, add text, span a cut, duplicate, move and delete pages. Resize the carousel and compare the exported cuts with the preview. Repeat in both themes.

[Gallery](gallery-coverage.md) · [Audit QA](audit-qa.md)

[Camera effect strip](regression-coverage-camera.md#camera-effect-strip) needs a device with live filters enabled.

Android crop handles: `node scripts/e2e/android-crop.mjs` needs unedited Retrato.jpg. Release drag, pan, undo and apply pending on device.
