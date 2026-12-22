# Regression coverage through build 17

The Android flows require an unlocked, onboarded Spanish QA phone, camera permission, the bundled Retrato.jpg sample and a 2× rear camera. Start on Fotos. Set AGENT_DEVICE to the executable bound to that phone. Run each flow separately.

```sh
node scripts/e2e/android-camera.mjs
node scripts/e2e/android-makeup.mjs
```

These are opt-in device checks. The normal CI test command runs the component and model tests without operating a phone. A passing UI selection does not prove visual fidelity.

| Incident | Automated coverage | Remaining gap |
| --- | --- | --- |
| Camera inactive on open, build 17 | camera-integration.test.ts drives LivePhotoCamera with mocked native outputs. android-camera.mjs covers real startup, zoom, switching and reopening | Physical sensor and OEM coverage beyond the test phone |
| Makeup crash on first look or lipstick, #58 | image-quality.test.ts renders pixels with CanvasKit. android-makeup.mjs applies Natural and Tono 2 then cancels | Repeat on the original 14T Pro GPU |
| Release-only landmark detection, R8 | releaseFaceCheck.test.ts and test:release-face on a release emulator. Portrait E2E exercises the UI | Emulator test is separate from normal CI |
| Missing Expo modules #54, Play auth #57, independent delivery #68 | workflows.test.ts checks workflow wiring. Release verifies artifacts and submits to internal tracks | Live credentials and concurrent Play edits only exercised on release |
| Camera return #71 and native buffers #17 | Camera startup and re-entry, shader tests | Capture-to-editor round trip and buffer stability under load |
| Library upgrade #26, saved HSL #50 | library-codec.test.ts and develop-shader.test.ts | Installed-app upgrades with a populated library |
| Export memory #27, controls #28 | export-plan, shader, layer-grading and image-quality tests | Sustained device memory measurements and editor-to-gallery pixel comparison |
| Translations #18, import placement #35, sample clarity #36, icons #20/#69, settings privacy link | Localization key and coverage tests | Visual and navigation checks on physical devices |
| Landing copy and screenshots #41–45 | Landing type check | Browser content and image regression tests |
| CI setup, parallelism and tool installation | Quality and release executions | Cold-cache and concurrent-run scenarios |

For every new user-visible regression, reproduce the failure in a device flow and add a focused integration test. Record which checks were actually run. Never run a live store submission as a routine test.
