# MediaPipe 1.5.0 and Android 9

Written on 2026-12-21, after [the comparison of ML Kit and MediaPipe](makeup-face-backend-comparison.md). MediaPipe was chosen, the minimum Android version was raised to 9 (API 28), and the branch moved through 1.1.0 to 1.5.0.

## Native metrics in 1.5.0

The latest stable release on Google's Maven repository is 1.5.0 (2026-12-18). From 1.2.0 on, `libmediapipe_tasks_jni.so` contains a second, native uploader that a Gradle exclusion cannot remove:

- the symbols `wireless_android_play_playlog::PortableClearcutUploader` and `mediapipe::tasks::core::logging::google_internal::ClearcutLoggingClient`,
- an HTTP client that calls `java/net/HttpURLConnection` through JNI,
- the endpoint `https://play.googleapis.com/log`.

These strings are absent from the 1.0.0 and 1.1.0 libraries and present in 1.2.0, 1.3.0, 1.4.0, and 1.5.0. Whether 1.5.0 calls that uploader during a face scan was not tested. Release builds remove the `INTERNET` permission to block network access.

The 1.5.0 Java logger uses the same `datatransport` entry points as 1.0.0, so the eight stand-in classes are unchanged. `face_landmarker.task` is unchanged since 2023 (SHA-256 `64184e22…0bc9ff`) and is still the current model. Version 1.5.0 requires API 28. The size and timing measurements below predate this upgrade.

| `tasks-core` | Minimum API | arm64 library | Native uploader | Notes |
| --- | --- | --- | --- | --- |
| 1.0.0 | 24 | 11.0 MB | no | |
| 1.1.0 | 24 | 14.4 MB | no | |
| 1.2.0 | 24 | 15.4 MB | yes | |
| 1.3.0, 1.4.0 | 28 | not measured | yes | |
| 1.5.0 | 28 | 12.8 MB plus LiteRT (5.9 MB) and its GPU delegate (3.4 MB) | yes | pinned, no 32-bit x86 |

## Size with 1.1.0 at API 28

| | `main` (API 26) | MediaPipe 1.0.0 (API 26) | MediaPipe 1.1.0 (API 28) |
| --- | --- | --- | --- |
| APK, arm64-v8a | 55.98 MB | 70.57 MB | 78.07 MB |
| APK, armeabi-v7a | 42.52 MB | 53.83 MB | 60.38 MB |
| APK, x86_64 | 56.86 MB | 74.11 MB | 82.19 MB |
| APK gzipped, arm64-v8a | 22.70 MB | 31.54 MB | 33.45 MB |
| APK gzipped, armeabi-v7a | 20.62 MB | 28.46 MB | 30.05 MB |
| `libmediapipe_tasks_jni.so`, arm64-v8a | | 11.02 MB | 14.37 MB |
| `libmediapipe_tasks_jni.so`, armeabi-v7a | | 7.7 MB | 10.12 MB |

The APK grew by 7.5 MB on arm64 between the two MediaPipe builds, and only 3.35 MB of that is the library. The rest comes from the minimum version: at API 28 the build tools store `classes.dex` uncompressed (7.53 MB against 3.18 MB compressed in `main`), which any build of Granea at API 28 pays, with or without makeup. `main` was not rebuilt at API 28. The gzipped sizes are the fair comparison: 1.1.0 adds 1.9 MB of download over 1.0.0 on arm64 and 10.8 MB over `main`.

## Scan time with 1.1.0

One run of the same benchmark, on the emulator while the host was busy with other builds:

| | ML Kit median | MediaPipe 1.1.0 median |
| --- | --- | --- |
| Loaded host, 135 scans each | 1212 ms (691–1801) | 99 ms (42–276) |

ML Kit ran 3.4 times slower than in the idle runs of the comparison, so the host load dominates these numbers. The ratio between the two is 12 to 1, against 9 to 1 for 1.0.0. An idle run with 1.1.0 is still to be done.

## Guards

- `plugins/with-release-permissions.cjs` removes `ACCESS_NETWORK_STATE` and the `datatransport` components from release manifests, next to `INTERNET`.
- `bun scripts/release/check-android-artifact.ts <apk or aab>` fails on a network permission, a `datatransport` class other than the stand-ins, known uploader markers in DEX, Clearcut markers outside `libmediapipe_tasks_jni.so`, or a missing detector, LiteRT runtime or model. The release workflow runs this check.
- `scripts/lint/androidTelemetry.test.ts` checks the pinned version, the exclusion, the stand-ins, the R8 rules, and that git does not ignore the module's sources.
- `pnpm run test:release-face <release apk>` installs a release APK on a running emulator and fails unless the app finds the face in the bundled portrait. The face landmarks module scans that photo once when the app is started with the boolean extra `cc.evuo.granea.faceCheck` and logs one JSON line under the tag `GraneaFaceCheck`. It reads nothing else from the intent, needs no permission, and adds no component. It is not part of the release workflow, which builds on EAS and has no emulator. Run it locally after changing the MediaPipe version or the R8 rules.

## The straight edge next to the face

The first export showed a faint line above and to the left of the face. It was a one-pixel line along the box that bounds the makeup, up to 25 levels brighter or darker than its neighbours. The shader returned the photo early outside that box, and on the GPU the pixels where the two paths met sampled the photo at a coarse mip level. The shader now reaches a single return for every pixel. The CPU renderer used in tests does not reproduce the artefact, so `image-quality.test.ts` checks that the box edge leaves striped input unchanged and that the shader keeps a single return.

## Still to verify on an emulator

- That the line is gone in the preview and the export of the Noche look on the 1.5.0 release build.
- `pnpm run test:release-face` against a release build: it has to pass, and fail when the Flogger keep rule is removed.
- Inspect logcat during detection for Clearcut, connection errors and upload attempts. Silence alone cannot establish that no attempt occurred.
- Check the 1.5.0 APK with the artifact script and measure its size and scan time on an idle host.
