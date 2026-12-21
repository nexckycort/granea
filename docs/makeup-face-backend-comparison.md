# Face landmark backends for makeup on Android: ML Kit and MediaPipe

Measured on 2026-12-20. The two candidates are:

- **ML Kit**: `com.google.mlkit:face-detection:16.1.7` with the bundled model, as on `feat/makeup`.
- **MediaPipe**: `com.google.mediapipe:tasks-vision:1.0.0` (Face Landmarker) with `face_landmarker.task` bundled, as on `feat/makeup-mediapipe` at the time. The branch has since moved to 1.5.0; see [After the decision](makeup-face-backend-update.md) for what changed and the new numbers.

iOS uses Apple Vision in both branches and is not part of this comparison.

## Recommendation

Use MediaPipe.

- It scans a photo about nine times faster (42 ms against 358 ms on the emulator).
- It found the one face ML Kit missed (a face lying on its side) and placed the face outline, brows, and nose better on the hard photos. On easy frontal faces the two are equivalent.
- It reports irises, which coloured contact lenses need. ML Kit does not.
- With the uploader excluded, the release APK contains no transport code and adds no component, provider, or permission to the manifest.
- It is open source under Apache 2.0. ML Kit is closed and under Google's terms of service.

It costs 1.9 MB more APK than ML Kit on arm64 (14.6 MB over `main` against 12.7 MB), and it brings maintenance work that ML Kit does not: hand-written R8 rules, stand-in classes tied to MediaPipe's logger, and and, from 1.2.0 on, an uploader in the native library that cannot be removed and is only kept offline by the missing `INTERNET` permission.

Neither library is free of telemetry as published. Both upload usage metrics through the same Google `datatransport` library, and both need it removed.

## Summary

| | `main` | ML Kit 16.1.7 | MediaPipe 1.0.0 |
| --- | --- | --- | --- |
| APK, arm64-v8a | 55.98 MB | 68.69 MB (+12.71) | 70.57 MB (+14.59) |
| APK, armeabi-v7a | 42.52 MB | 52.09 MB (+9.57) | 53.83 MB (+11.31) |
| APK, x86_64 | 56.86 MB | 70.74 MB (+13.88) | 74.11 MB (+17.25) |
| APK gzipped, arm64-v8a | 22.70 MB | 29.99 MB (+7.29) | 31.54 MB (+8.84) |
| APK gzipped, armeabi-v7a | 20.62 MB | 27.22 MB (+6.60) | 28.46 MB (+7.84) |
| Scan time, median | | 358 ms | 42 ms |
| First scan after start | | 606–1154 ms | 262–495 ms |
| Faces found in 8 photos with a face | | 7 | 8 |
| Points | | 133, of which 131 are stored | 478, of which 149 are stored |
| Irises | | no | yes, centre and 4 rim points per eye |
| Uploads usage metrics as published | | yes | yes |
| Transport code in the release APK | none | yes, on the build measured here | none |
| Manifest additions over `main` | | 1 provider, 1 receiver, 3 services, 1 activity | none |
| Licence | | ML Kit Terms of Service, closed source | Apache 2.0 |
| Minimum Android | | not checked, builds at API 26 | API 24 for 1.0–1.3, API 28 from 1.4 |
| 32-bit x86 library | | not checked | yes in 1.0.0, dropped in 1.5.0 |

Sizes are in units of 10⁶ bytes.

## How it was measured

- **Builds.** Three release APKs from the same generated Android project with `assembleRelease` for arm64-v8a, armeabi-v7a, and x86_64, with R8 on: `origin/main` (its JavaScript, no face module), ML Kit, and MediaPipe at commit 47eed5b.
- **The ML Kit build.** `origin/feat/makeup` did not contain the detector's native sources when this branch started, because the ignore rule for the generated `android` folder also matched the module. The ML Kit module was copied from the working tree of the agent on that branch, before its uploader was removed. Its later commit f35630b removes the uploader, but a clean checkout of it does not build a release: R8 reports `Missing class com.google.android.datatransport.cct.CCTDestination`. The stub it mentions sits under a `com/google/android/` folder and is still ignored there. The ML Kit numbers here are therefore for the unpatched module. Removing the uploader would shrink it by a few tens of kilobytes.
- **Per-ABI size.** Each universal APK had the byte ranges of the other ABIs' libraries cut out. "Gzipped" is that file through `gzip -6`, as a stand-in for download size.
- **Landmarks and timings.** A small benchmark app ran both detectors in one process on the same nine photos on the emulator. It compiled the MediaPipe detector class of this branch and the ML Kit steps of `feat/makeup` (new client per scan, accurate mode, all contours, minimum face size 0.08). It logged every landmark and 15 timed scans per photo and detector after one untimed scan. A script checked that the landmarks used for the renders equal the module's own output.
- **Renders.** `apps/mobile/tests/tools/render-makeup.ts` drew the Natural and Noche looks with each set of landmarks, so any difference between panels comes from the landmarks alone.
- **Emulator.** A separate AVD (`granea_mp_api37`) with the same system image and hardware profile as `Medium_Phone_API_37.0` (Android 17, x86_64, Google Play image). A second instance of the original AVD could not start while the first was running. The emulator is not a phone: it runs x86_64 code on a desktop CPU, so absolute times will be higher on low-end phones. The ratio is the useful number.

Photos: the bundled `portrait.jpg` and `person.jpg`, MediaPipe's rotated test portrait, and six public-domain NASA portraits from Wikimedia Commons, all at preview size (longest edge 1280 px or less).

## Landmark accuracy

On frontal faces the two backends agree within 1–4 % of the distance between the eyes on lips, eyes, and brows, and the rendered makeup is hard to tell apart. ML Kit's contours come from the same family of face mesh. The differences show on harder photos.

| Photo | What it tests | ML Kit | MediaPipe |
| --- | --- | --- | --- |
| `portrait` (bundled) | Three-quarter view, hair over the face | Face found. The nose bridge ends on the side of the nose instead of the tip. | Face found. Outline 9 % tighter around the forehead. |
| `person` (bundled) | No face | No face | No face |
| `glasses` | Thick frames, black and white | Fine | Fine |
| `glasses2` | Thin frames, smile, older face | Outline runs into the hair on one side, nose bridge slanted | Outline follows the face |
| `smile` | Open smile with teeth | Fine | Fine. Inner lip ring slightly tighter around the teeth. |
| `tilted` | Tilted head, hair across one side | Fine | Fine |
| `turned` | Slightly turned, fringe over the forehead | Brows placed above the real brows, in the fringe (15 % apart from MediaPipe's) | Brows on the brows |
| `small` | Face about a quarter of the frame width | Fine | Fine |
| `rotated` | Face lying on its side, as in a photo stored sideways | **No face** | Face found, makeup correct |

Mean distance between the two backends' contours, as a percentage of the distance between the eyes:

| Photo | Outline | Outer lips | Inner lips | Eyes | Brows |
| --- | --- | --- | --- | --- | --- |
| portrait | 9.2 | 2.1 | 1.4 | 3.2 | 2.3 |
| glasses | 5.3 | 3.8 | 2.4 | 2.1 | 2.7 |
| glasses2 | 13.3 | 3.0 | 3.0 | 2.6 | 4.4 |
| smile | 2.5 | 3.1 | 2.0 | 2.2 | 3.2 |
| tilted | 4.1 | 2.4 | 2.2 | 2.2 | 2.2 |
| turned | 6.1 | 2.6 | 2.4 | 2.1 | 14.9 |
| small | 3.4 | 1.3 | 0.9 | 1.3 | 1.0 |

The side-by-side images are in `/tmp/claude-1000/-home-nexckycort-Proyectos-granea/3eef6c9f-285e-4238-97e5-5e777f142fee/scratchpad/compare/`. That folder is temporary and not part of the repository. Each image has two rows (Natural, Noche) and three panels: the landmarks of both backends over the photo (ML Kit cyan, MediaPipe yellow) or the original, then ML Kit, then MediaPipe.

- Whole face: `portrait-face.png`, `glasses-face.png`, `glasses2-face.png`, `smile-face.png`, `tilted-face.png`, `turned-face.png`, `small-face.png`, `rotated-face.png`
- Eyes, brows, and eyeliner: the same names ending in `-eyes.png`
- Lips: the same names ending in `-lips.png`
- No face: `person-full.png`
- The app itself with MediaPipe: `app-mediapipe-preview-evening.png`, `app-mediapipe-export-evening.jpg`, `app-mediapipe-no-face.png`

This is a small set. It has no dark or backlit photos, no profile views, no children, no masks, and no groups.

## App size

The table in the summary has the totals. Where the bytes go on arm64-v8a:

| | ML Kit | MediaPipe |
| --- | --- | --- |
| Native library | `libface_detector_v2_jni.so`, 8.52 MB | `libmediapipe_tasks_jni.so`, 11.02 MB |
| Models in the APK | 3.87 MB across 14 files | 3.33 MB (`face_landmarker.task`, 3.76 MB before compression) |
| Dex growth over `main` | 0.61 MB | 0.45 MB |

Native libraries are stored uncompressed in the APK, so they count in full. `face_landmarker.task` includes a 0.96 MB blendshapes model that Granea does not use. Repacking the file without it would save about 0.85 MB, at the price of shipping a modified model bundle. It was left as published.

## Detection time

Median of 135 timed scans per run (9 photos, 15 scans each), decoding the JPEG included, on the emulator with the host idle:

| Run | ML Kit median | MediaPipe median | ML Kit range | MediaPipe range |
| --- | --- | --- | --- | --- |
| 2 | 356.8 ms | 41.6 ms | 222–479 ms | 12–92 ms |
| 3 | 360.1 ms | 42.0 ms | 215–475 ms | 14–107 ms |

An earlier run while the host was building at a load of 30 gave 1340 ms and 102 ms. It is not used above, but the ratio held.

ML Kit creates a new client for every scan, as its module does, and runs the accurate detector. MediaPipe keeps one detector for the life of the module. The first scan after start, which loads the models, took 606–1154 ms with ML Kit and 262–495 ms with MediaPipe.

## Telemetry and network

Both libraries are built to report usage to Google. Neither sends the photo.

### MediaPipe

- **Dependencies.** `tasks-core` 1.0.0 depends on `com.google.android.datatransport:transport-api`, `transport-backend-cct`, and `transport-runtime`. The same holds for 0.10.35, 1.2.0, 1.4.0, and 1.5.0.
- **Code.** `TasksStatsLoggerFactory.create` in the published AAR returns `TasksStatsProtoLogger` with a `RemoteLoggingClient`, which opens a transport to `CCTDestination` under the log source `COREML_ON_DEVICE_SOLUTIONS`. The events carry the app's package name and version, the MediaPipe version, the task name and mode, and counts and latencies. The no-op logger also in the AAR is not the one used.
- **Notice.** The AAR's `META-INF/NOTICE` begins with a privacy notice: "MediaPipe Tasks APIs send metrics about the performance and utilization of the APIs in your app to Google."
- **Observed.** The benchmark app used both libraries as published and had network access. Its log shows `Storing event ... name=COREML_ON_DEVICE_SOLUTIONS for destination cct` (MediaPipe) and `name=FIREBASE_ML_SDK` (ML Kit), then `Making request to: https://firebaselogging.googleapis.com/v0cc/log/batch` with `Status Code: 200`. So both do upload when they can.
- **Native library.** In 1.0.0 and 1.1.0, `libmediapipe_tasks_jni.so` imports no socket, connect, or name-resolution symbols and contains no service URLs. From 1.2.0 on it does; see [After the decision](makeup-face-backend-update.md).
- **Manifest.** The MediaPipe AARs declare no permission and no component.

What this branch does about it: the module excludes the `com.google.android.datatransport` group and provides eight small no-op classes with the names MediaPipe links against (`TransportRuntime`, `CCTDestination`, `Transport`, and so on). MediaPipe's logger runs, and every event is dropped in memory. This was chosen over removing the uploader's manifest entries because it leaves nothing in the app that could store or send an event.

Verified on the release APK of this branch:

- The module's runtime dependency tree is `tasks-vision`, `tasks-core`, `guava`, `flogger`, `flogger-system-backend`, and `protobuf-javalite`. No `datatransport`, Firebase, or Play services artifact.
- The dex files contain no string matching `datatransport`, `firebaselogging`, `CctTransportBackend`, `clearcut`, `crashlytics`, or `com/google/mlkit`.
- The merged manifest has the same permissions and the same components as `main`: 5 providers, 1 receiver, 2 services. There is no `INTERNET` permission.
- A scan in the app produced no `TransportRuntime` log line.

`ACCESS_NETWORK_STATE` was in all three release manifests measured here, `main` included, so it does not come from either library alone. The release manifest now removes it.

### ML Kit

- **Dependencies.** `face-detection` 16.1.7 depends on the same three `datatransport` artifacts, plus `play-services-base`, `play-services-basement`, `play-services-tasks`, `firebase-components`, and `firebase-encoders`.
- **Manifest, unpatched build.** Over `main` it adds `MlKitInitProvider` (a content provider that runs at app start), `MlKitComponentDiscoveryService`, `TransportBackendDiscovery` with the `CctBackendFactory` backend, `JobInfoSchedulerService`, `AlarmManagerSchedulerBroadcastReceiver`, and `GoogleApiActivity`.
- **Dex, unpatched build.** Contains the `datatransport` runtime and `CctTransportBackend`.
- **Patched.** `origin/feat/makeup` at f35630b excludes the upload backend and removes the scheduler components from release manifests. It could not be built or inspected here, as explained under "How it was measured". By its description it keeps `transport-runtime` in the app and removes its entry points, where this branch keeps none of the library.

In both cases the release build has no `INTERNET` permission, so nothing could be sent even before these changes. The removal matters because the app should not contain code that tries.

### Licences

- MediaPipe Tasks: Apache 2.0, from the Maven POM. Its dependencies Flogger, Guava, and protobuf are Apache 2.0 and BSD.
- `face_landmarker.task`: downloaded from Google's model storage (SHA-256 `64184e22…0bc9ff`). Its licence was not checked beyond the MediaPipe project's own. Confirm it against the model card before release.
- ML Kit: "ML Kit Terms of Service", from the Maven POM. Closed source.

## Features and robustness

| | ML Kit | MediaPipe |
| --- | --- | --- |
| Regions Granea stores | All | All, as fixed index lists into the mesh |
| Irises | No | Yes |
| Other outputs, unused | Smile and eye-open probabilities, head angles | Blendshapes, 3D coordinates, face transform |
| Rotated faces | Missed the face on its side | Found it |
| Small faces | Found a face a quarter of the frame wide | Same. Faces smaller than that were not tested. Its detector is the short-range one, meant for faces near the camera. |
| Several faces | All faces | Up to 4 here. The largest is kept either way. |
| Needs Google Play services on the device | No with the bundled model, but links its client libraries | No |

## Integration cost and risks

**MediaPipe**

- No published R8 rules for 1.0.0. The module keeps `com.google.mediapipe.framework`, protobuf message fields, and Flogger. Missing rules fail only in release builds: the first release APK here rejected every scan until Flogger was kept.
- The stand-in classes match what `RemoteLoggingClient` 1.0.0 calls. An upgrade can call more and fail at runtime with a missing method. Another dependency that brings the real `datatransport` fails the build with duplicate classes, which is the intended alarm.
- Versions from 1.2.0 on contain a second uploader in the native library. The branch now uses 1.5.0 and accepts it; see [After the decision](makeup-face-backend-update.md).
- A 3.8 MB binary model lives in the repository.
- The makeup shapes were tuned on ML Kit landmarks. The nose points were matched to ML Kit's by measurement, and the renders agree, but eyeshadow and liner sit on slightly tighter eye rings.
- Android and iOS already use different detectors, so this adds no new cross-platform difference.

**ML Kit**

- Also needs a keep rule for its reflective registrars.
- Its uploader has to be removed through dependency and manifest edits, and its `datatransport` runtime stays.
- A content provider starts with the app.
- No irises, so contact lenses would need a second model or an estimate.
- Closed source, so none of the above can be checked beyond the bytecode.

**Not built here.** The two TensorFlow Lite models inside `face_landmarker.task` could run on LiteRT alone, without MediaPipe's runtime and logger. That would likely be smaller and need no stand-ins, but the face crop, anchor decoding, and landmark projection would have to be written and tested by hand.

## What was verified in the app

On the release APK of this branch, on the emulator:

- The makeup panel of the portrait sample shows the looks, so the scan found the face.
- The Evening (Noche) look draws lips, brows, eyeshadow, and eyeliner in the preview.
- Export saved a JPEG whose makeup matches the preview.
- A landscape sample shows "No face was found in this photo."

Not verified:

- A physical phone, and therefore real scan times, memory, and the arm64 and armeabi-v7a libraries at runtime.
- iOS, which is unchanged.
- The app with the ML Kit backend. ML Kit ran only inside the benchmark app.
- Android 8 and 9. The emulator runs Android 17.
