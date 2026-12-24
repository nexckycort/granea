# Regression coverage through build 17

The Android flows require an unlocked, onboarded Spanish QA phone, camera permission, the bundled Retrato.jpg sample and a 2× rear camera. Start on Fotos. Set AGENT_DEVICE to the executable bound to that phone. Run each flow separately.

```sh
node scripts/e2e/android-library-back.mjs
node scripts/e2e/android-camera.mjs
node scripts/e2e/android-camera-link.mjs
node scripts/e2e/android-guides.mjs
# Single-shot mode, non-private scene. Leaves a new photo in the test library.
node scripts/e2e/android-capture.mjs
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
# Import a 12 MP photo and stack several effects on it first. Saves several copies to the gallery.
GRANEA_PHOTO=photo.jpg ANDROID_SERIAL=serial node scripts/e2e/android-export-memory.mjs
# Any JPEG. Adds it to the gallery of the phone and leaves three copies in the test library.
GRANEA_JPEG=photo.jpg ANDROID_SERIAL=serial node scripts/e2e/android-receive.mjs
# Deletes all data of the app. Only for a QA phone or an isolated QA build (GRANEA_PACKAGE).
GRANEA_CLEAR_DATA=yes ANDROID_SERIAL=serial node scripts/e2e/android-backup.mjs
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
| Hermes OOM when switching on the level | GearSettings and Guides with mocked gravity, plus 3,000 frames through the installed SkiaCamera with simulated texture disposal | android-guides.mjs failed before the texture patch and passed after it on Xiaomi 2107113SG | Native allocation growth and long sessions |
| Photo kept its small size after a panel closed, last frame of a drag lost | skia-redraw.test.ts compiles the redraw methods of the installed Skia and fails without the patch | android-panel-resize.mjs passed 40 rounds on Xiaomi 2107113SG with the patch. An instrumented release build on Xiaomi 2107113SG with a forced delay kept the old size 8 of 8 times without the patch and 0 of 8 with it | Too rare to reproduce reliably at natural timing. Last frame of a drag has no scenario. Repeat on iOS |
| First makeup look or lipstick #58 | CanvasKit pixel rendering in image-quality.test.ts | android-makeup.mjs passed on Xiaomi 2107113SG | Repeat on 14T Pro GPU |
| Release landmark detection with R8 | releaseFaceCheck.test.ts checks wiring | test:release-face on release emulator | Separate from routine CI |
| Camera return #71 | Partial. CameraScreen passes the captured photo to editing with routing mocked | android-capture.mjs passed on Xiaomi 2107113SG | Repeat on iOS |
| App Review 5.1.1(iv): the button before the camera request said “Allow camera access” | camera-permission-integration.mjs renders the step in Spanish and English, answers yes and no, and checks that every camera screen uses it | Missing. device.mjs needs the camera permission granted | Fresh install on iPhone and iPad: camera, photo booth and QR scanner |
| Android native buffers and portable shaders #17 | Partial. CanvasKit shader tests | Partial. Camera preview opens on device | Buffer stability and pixel fidelity |
| Library upgrade #26 | Partial. library-codec.test.ts validates migrations | Missing | Upgrade a populated installation |
| Saved HSL #50 | develop-shader.test.ts | Missing | Reopen an older edit on device |
| Export memory #27, buffer per exported tile | export-tiles.test.ts places tiles with CanvasKit. Partial for the rest: export-plan and image-quality tests | android-export-memory.mjs failed before the tile fix and passed after it on Xiaomi 2107113SG | iOS and phones with 4 GB or less |
| Memory kept after an export: Skia's GPU and decoded photo caches, and JS buffers | export-memory.test.ts checks when the caches are purged, compiles the purge of the installed Skia, and fails without the patch | android-export-memory.mjs failed on main (339 MB over the editor after leaving it) and passed with the purge (64 MB under it) on Xiaomi 2107113SG. Exported PNGs were identical at 12 MP and 4K. Measured by hand on an Android 15 emulator with 2.5 GB: 354 to 270 MB, without GPU memory, which it does not report | iOS, where the purge has not been built or run. Long batches and physical phones with 4 GB or less |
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
| Sheets that play their exit, and the next modal after them | modal-gate.test.ts | android-dialog.mjs passed on a Xiaomi 2107113SG with Android 14, release build | iOS, where a modal presented too early is dropped |
| Framing a collage photo with the fingers | framing.test.ts | Checked by hand on an Android 37 emulator in Layout | Collages with rotated prints, and iOS |
| Camera opened as a page instead of a tab, and its permission button floated over an empty screen | library-back.test.ts for the tab and Back. camera-integration.test.ts for the notice, the request and the way to the settings | android-tabs.mjs passed on an Android 37 emulator, release build. Granting the permission, android-capture.mjs, android-camera-catalog.mjs and android-camera-link.mjs passed there too. android-camera.mjs needs a 2× lens and was not completed | iOS, and denying the permission twice on a device |
| Bundled sample photos shown as memories | memories.test.ts, and library-samples.test.ts for libraries saved before samples were marked | android-tabs.mjs passed on an Android 37 emulator, release build | Upgrade of a populated installation, and iOS |
| Outline of the camera plate changed with every camera | Missing. Bun does not lay out views | Checked by hand on an Android 37 emulator | iOS |
| First tap on ✕ in Explorar cámaras only hid the keyboard, and the decades were cut in half above it | camera-integration.test.ts checks that the deck lets taps through. Missing for the layout | android-camera-catalog.mjs failed before the fix and passed after it on a Xiaomi 2107113SG with Android 14, release build | iOS |
| Page buttons of the year in review hidden below the page | Missing. Bun does not lay out views | android-year-review.mjs failed before the fix and passed after it on a Xiaomi 2107113SG with Android 14, release build | iOS and small screens |
| Photos shared from other apps or opened with Granea | incoming.test.ts checks formats, names, the iOS Inbox, the queue and the whole path from delivery to editor or selection with native modules mocked. receivePhotos.test.ts checks the manifest settings and that native and JavaScript limits match | android-receive.mjs passed on an Android 37 emulator with a release build. The first run found a crash at startup in every build with the module | See below |
| Dehaze and noise reduction (new) | cleanup.test.ts renders the app's own stages with CanvasKit: identity, noise and edge, sharpening order, halo, neutral greys, crops, and preview against a 3× export. cleanup-data.test.ts covers the library, presets, QR, paste and Lightroom. detail-panel.test.ts drives the panel | android-cleanup.mjs passed on an Android 37 emulator with a release build | Shader compilation and slider speed on Adreno and Mali, the preview while its haze map is built, a 12 MP export and its memory, iOS, and the panel with large text |
| Several local masks per photo, with subject, sky and background | local-masks.test.ts covers migration from versions 10 and 11, files, sharing and strokes. local-masks-shader.test.ts compares pixels with the released single mask. local-masks-render.test.ts runs the engine over CanvasKit and compares the staged preview with a tiled export in six framings. mask-session.test.ts covers cancelled and replaced detections | android-masks.mjs passed on an Android 37 emulator with a release build: subject, background, a stroke, undo and a photo without a subject | Saving and reopening a detected mask, the sky mask, GPU compile and frame time of the mask variants, memory with six areas, upgrading a populated library, small screens with large text, screen readers, and all of iOS |
| Backup and restore, new feature | backup.test.ts covers the manifest, path safety and merge rules. backup-restore.test.ts restores real files into every kind of data, and kills the process after each change to the disk, during the restore and during the next launches. modules/granea-backup/android/check-archive.sh and check-swift.sh check the ZIP code on Linux, including 4.6 GB archives with 66,000 files on a 64 MB heap, damaged and hostile archives, and backups exchanged between Kotlin and Swift | android-backup.mjs passed on an Android 37 emulator with a release build, with nine photos and 4.9 MB in Downloads | Progress, cancellation from the screen, speed and memory with several GB, an SD card or cloud drive as destination, and large text. The Android module compiles for release. GraneaBackupModule.swift, with the iOS pickers, security-scoped and iCloud files, has not been compiled |
| HEIF export | export-format.test.ts and tools/export-formats.mjs run the real renderer with a stand-in for the native encoder: type, extension, size, fallback and cleanup. check-tiles.sh checks the color conversion on the JVM | android-export-formats.mjs passed on an Android 37 emulator with a release build and its software encoder. An 11 MP portrait took 0.95 MB as HEIF and 1.47 MB as JPEG at 95 | Encoders of real phones, above all those without constant quality, color in other viewers, odd crops, exports under 512 px, memory at 36 MP with android-export-memory.mjs, and sharing. The iOS module has not been compiled |
| HDR lost on export | The same tests compare the gain map with the photo after crops, rotations, flips, straighten and perspective, and check the SDR fallbacks | android-export-formats.mjs passed on an Android 37 emulator with a release build and a synthetic Ultra HDR photo: the export kept its gain map | Photos of real phones, each EXIF orientation, and the look on an HDR screen. Not available on iOS |
| Storage grew with temporary copies of every picked photo, HEIC photos converted at quality 100 and full-size PNG copies | picked-files.test.ts checks which files are deleted and which never are. tools/incoming-integration.mjs runs an import from the picker, with one damaged photo. tools/capture-date-integration.mjs checks the quality of a converted HEIC | android-stale-cache.mjs passed on an Android 36 emulator with a release build. By hand there: importing four 12 MP photos freed the 10.5 MB of copies and kept the originals byte for byte, and a flattened copy took 0.44 MB instead of 2.05 MB as PNG | iOS, a real HEIC, and the camera, collage, preset, LUT and QR pickers on a device |
| Store rating dialog and the Valorar Granea row | review.test.ts covers the policy and stored state, and runs the export hook with a fake store: no request on the first day, after an error, while the result is open, or twice for one version | android-store-page.mjs opens the store page from About. Passed on an Android 37 emulator with a release build | The dialogs themselves. Google Play shows one only to builds installed from Play, and Apple shows none in TestFlight. Neither reports whether it appeared. Not run on iOS |

Received photos:

- On the emulator, cold and warm starts, coming back to the app, and two photos shared from the file manager worked with a release build. Relaunch from recents and an activity restored after its process died have not been checked. `am` cannot send a list of URIs, so share several photos by hand.
- Cloud providers that download while the photo is copied, a full disk, and photos of 100 MP or more.
- DNG and CR2 files. Granea is offered only when the other app reports an image type. Some file managers report `application/octet-stream` for CR2, and those have to be imported from Granea.
- Android 9 has no callback with the saved state of the activity. A photo could be imported again if the system restores the activity there without going through recents.
- iOS has not been built or run: which apps offer to copy photos to Granea, the cold and warm links, and the Inbox cleanup. There is no share extension, see [release.md](release.md#ios-share-extension).

For every new user-visible regression, reproduce the failure in a device flow and add a focused integration test. Record which checks were actually run. Never run a live store submission as a routine test.
