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
# Needs Ciudad.jpg unedited, or another sample named in GRANEA_PHOTO.
node scripts/e2e/android-ux.mjs
# Import a 12 MP photo and stack several effects on it first. Saves several copies to the gallery.
GRANEA_PHOTO=photo.jpg ANDROID_SERIAL=serial node scripts/e2e/android-export-memory.mjs
```

These are opt-in device checks. The normal CI test command runs the component and model tests without operating a phone. A passing UI selection does not prove visual fidelity.

Scope: all 24 commits titled `fix` on main through a426d49, plus the build 17 device incidents and release landmark check. “Partial” means the test covers a related contract but cannot detect the full incident.

| Incident | Integration coverage | E2E coverage | Remaining gap |
| --- | --- | --- | --- |
| Inactive camera on open, build 17 | LivePhotoCamera with mocked native outputs, zoom and exposure | android-camera.mjs passed after local fix, failed before | EV on a physical camera |
| Hermes OOM when switching on the level | GearSettings and Guides with mocked gravity, plus 3,000 frames through the installed SkiaCamera with simulated texture disposal | android-guides.mjs failed before the texture patch and passed after it on Xiaomi 2107113SG | Native allocation growth and long sessions |
| Photo kept its small size after a panel closed, last frame of a drag lost | skia-redraw.test.ts compiles the redraw methods of the installed Skia and fails without the patch | android-panel-resize.mjs passed 40 rounds on Xiaomi 2107113SG with the patch. An instrumented release build on Xiaomi 2107113SG with a forced delay kept the old size 8 of 8 times without the patch and 0 of 8 with it | Too rare to reproduce reliably at natural timing. Last frame of a drag has no scenario. Repeat on iOS |
| First makeup look or lipstick #58 | CanvasKit pixel rendering in image-quality.test.ts | android-makeup.mjs passed on Xiaomi 2107113SG | Repeat on 14T Pro GPU |
| Release landmark detection with R8 | releaseFaceCheck.test.ts checks wiring | test:release-face on release emulator | Separate from routine CI |
| Camera return #71 | Partial. CameraScreen passes the captured photo to editing with routing mocked | android-capture.mjs passed on Xiaomi 2107113SG | Repeat on iOS |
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
| Name sheet hidden behind the Android keyboard | Missing. Bun cannot measure the keyboard | Checked by hand on an Android 37 emulator with Gboard: the keyboard opens on its own and the sheet stays above it | iOS, and a scripted flow |
| Tool tiles with the label against the bottom edge | Missing for layout | Checked by hand on an Android 37 emulator | iOS and large text |
| Photo flashed at its final size, with black frames, when a panel opened or closed | zoom.test.ts covers the zoom that shares the fixed canvas. Partial: Bun cannot draw an Android surface | android-panel-resize.mjs passed on an Android 37 emulator, debug and release builds, and on a Xiaomi 2107113SG with Android 14, release build. The frames were also inspected in screen recordings | iOS |
| Drag of a curve point, a control point or a layer taken over by the scroll view after a few pixels, Android | Missing. Bun has no native scroll view | android-ux.mjs for the curve and android-selective.mjs for control points passed on an Android 37 emulator, debug and release builds, and on a Xiaomi 2107113SG with Android 14, release build. A curve drag failed before the fix. Layers checked by hand | iOS |
| Adjustments lost by tapping ✕ in a panel | feedback.test.ts covers the toast and its action | android-ux.mjs passed on an Android 37 emulator, debug and release builds, and on a Xiaomi 2107113SG with Android 14, release build | iOS |
| Photo opening from its thumbnail and returning to it (Android) | framing.test.ts checks that it takes off covering its thumbnail and lands in place under an open panel. photo-tile.test.ts checks the reported origin | android-ux.mjs checks that the roll keeps its place. The flight was inspected in recordings on an Android 37 emulator, debug and release builds. On a Xiaomi 2107113SG, release build, 9 to 10% of the frames were janky while opening and at most 9% while leaving | A low-end phone. iOS uses the native transition |
| Sheets that play their exit, and the next modal after them | modal-gate.test.ts | android-dialog.mjs passed on a Xiaomi 2107113SG with Android 14, release build | iOS, where a modal presented too early is dropped |
| Framing a collage photo with the fingers | framing.test.ts | Checked by hand on an Android 37 emulator in Layout | Collages with rotated prints, and iOS |
| Camera opened as a page instead of a tab, and its permission button floated over an empty screen | library-back.test.ts for the tab and Back. camera-integration.test.ts for the notice, the request and the way to the settings | android-tabs.mjs passed on an Android 37 emulator, release build. Granting the permission, android-capture.mjs, android-camera-catalog.mjs and android-camera-link.mjs passed there too. android-camera.mjs needs a 2× lens and was not completed | iOS, and denying the permission twice on a device |
| Bundled sample photos shown as memories | memories.test.ts, and library-codec.test.ts for libraries saved before samples were marked | android-tabs.mjs passed on an Android 37 emulator, release build | Upgrade of a populated installation, and iOS |
| Outline of the camera plate changed with every camera | Missing. Bun does not lay out views | Checked by hand on an Android 37 emulator | iOS |

For every new user-visible regression, reproduce the failure in a device flow and add a focused integration test. Record which checks were actually run. Never run a live store submission as a routine test.
