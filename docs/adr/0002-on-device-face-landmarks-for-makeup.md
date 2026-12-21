# 2. Detect face landmarks on the device for makeup

Status: accepted, 2026-12-20

## Context

Makeup (lipstick, blush, contour, highlighter, brows, eyeshadow, eyeliner) has to know where the lips, cheeks, eyes, brows, nose, and jaw are. Granea makes no network requests, and release builds remove the `INTERNET` permission, so the detector and its model must ship inside the app. The result has to be the same for the preview, the export tiles, and the full-size export, and editing must stay responsive on low-end phones.

Options considered:

| Option | Regions | Size added | Notes |
| --- | --- | --- | --- |
| ML Kit face detection, bundled model (`com.google.mlkit:face-detection`) | Face oval, brows, eyes, lips, nose bridge and base | About 6 MB of download and 12 MB installed on arm64 | Android and iOS. The iOS pod is large and pulls in Google utility pods. |
| ML Kit, unbundled (`play-services-mlkit-face-detection`) | Same | About 0.8 MB | Downloads the model through Google Play services at runtime. Not possible offline. |
| MediaPipe Face Landmarker with a bundled `.task` file | 478 points, including irises | 3.8 MB of model plus an 11 MB native library on arm64 | Largest option. The only one with iris landmarks. Reports usage to Google unless its uploader is removed. |
| Apple Vision (`VNDetectFaceLandmarksRequest`) | Jaw, brows, eyes, lips, nose, pupils | None, part of iOS | iOS only. |

## Decision

- **One local Expo module, two detectors.** `apps/mobile/modules/granea-face-landmarks` exposes `detect(uri)`. On Android it runs MediaPipe Face Landmarker 1.0.0 on the CPU with `face_landmarker.task` bundled in the module's assets, and maps the 478-point mesh onto the stored regions in `FaceMesh.kt`. [The comparison with ML Kit](../makeup-face-backend-comparison.md) has the measurements behind this choice. On iOS it runs Apple Vision. Both run fully on the device.
- **A neutral result.** Each platform returns normalized polylines per region. `face.ts` joins them into rings, validates them, and keeps the largest face that has every region. The two detectors disagree on point counts, on which eye is "left", and on whether the outline is a full oval or only the jaw, so the geometry code depends on none of that.
- **One scan per photo, on the preview.** The 1280 px preview is scanned once and the landmarks are stored on the photo as `Photo.face`, as coordinates normalized to the photo and rounded to four decimals (about 2 KB of JSON). `null` records that the photo shows no face. The file is decoded without EXIF rotation, the way Skia draws it.
- **The face belongs to the photo, the makeup to the look.** `Edit.makeup` holds only settings: an optional look id, a global strength, and a colour and amount per part. Copying an edit and saving a preset carry `Edit.makeup`. They never carry `Photo.face`, so pasted makeup lands on the target photo's own face. A photo that receives makeup before it was scanned is scanned in the background by `useFaceScans`.
- **Makeup is a shader on the source photo.** `makeupShader.ts` wraps the photo before the composition, develop, and edit shaders, in preview and in export. Landmarks are in photo coordinates, so crops, rotations, and perspective need no extra math, and filters grade the makeup together with the skin. Shapes are analytic (polygon distance for lips, eyes, and brows, soft ellipses for cheeks and eyelids, soft strokes for contour and highlighter) with sizes in units of the distance between the eyes. The pass reads the photo once per pixel and returns early outside the face, so it is not a spatial layer and has no entry in `spatialEffects.ts`.
- **Irises are optional.** MediaPipe reports the centre and four rim points of each iris. They are stored as `Face.irises`, in the order of `eyes`. Apple Vision reports none, faces stored without them stay valid, and nothing draws them yet.
- **No uploader in the app.** MediaPipe Tasks sends usage metrics to Google through the `datatransport` libraries. The module excludes that dependency and ships no-op classes for the entry points MediaPipe links against, so events are discarded in memory and the release APK contains no transport code.
- **Format version stays at 2.** `Photo.face` and `Edit.makeup` are optional fields, validated in `libraryCodec.ts` and `editCodec.ts`. Libraries written before this change decode unchanged. A damaged face is dropped and the photo is scanned again.

## Consequences

- The Android APK grows by 14.6 MB on arm64 and 11.3 MB on armeabi-v7a over `main`: an 11.0 MB native library (7.7 MB on armeabi-v7a) and 3.3 MB of model. The iOS app does not grow.
- MediaPipe 1.0.0 ships no R8 rules. The module's consumer rules keep the classes its native library looks up by name and keep Flogger, which finds its caller by class name. Without them debug builds work and release builds fail every scan.
- The no-op `datatransport` classes are tied to the entry points MediaPipe 1.0.0 uses. A MediaPipe upgrade can link against more of them, and another dependency that brings the real library fails the build with duplicate classes. Re-check the release APK for `datatransport` after either change.
- MediaPipe 1.4 and later need Android 9 (API 28) and add LiteRT libraries. Granea supports API 26, so upgrading past 1.3 means raising the minimum version.
- An older build that opens a library written by this one keeps the photos and drops the makeup settings and faces on its next save, as with any optional field.
- Coloured contact lenses can use the stored irises on Android. iOS needs an estimate from the eye outline or the pupils Vision reports. Lashes are not drawn either: they need textures or strokes that follow each lid, not a flat shape.
- Shapes are placed from landmarks alone. Hair or a hand over the face is tinted like skin, and strongly turned faces get approximate contour strokes.
- The two detectors place landmarks slightly differently, so the same photo can look slightly different on Android and iOS. Within one device, preview and export always agree because both use the stored landmarks.
- A scan failure is remembered for the session only. A build without the native module shows a message in the makeup panel and renders photos without makeup.
