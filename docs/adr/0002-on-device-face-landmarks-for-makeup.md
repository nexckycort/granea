# 2. Detect face landmarks on the device for makeup

Status: accepted, 2026-12-20

## Context

Makeup (lipstick, blush, contour, highlighter, brows, eyeshadow, eyeliner) has to know where the lips, cheeks, eyes, brows, nose, and jaw are. Granea makes no network requests, and release builds remove the `INTERNET` permission, so the detector and its model must ship inside the app. The result has to be the same for the preview, the export tiles, and the full-size export, and editing must stay responsive on low-end phones.

Options considered:

| Option | Regions | Size added | Notes |
| --- | --- | --- | --- |
| ML Kit face detection, bundled model (`com.google.mlkit:face-detection`) | Face oval, brows, eyes, lips, nose bridge and base | About 6 MB of download and 12 MB installed on arm64 | Android and iOS. The iOS pod is large and pulls in Google utility pods. |
| ML Kit, unbundled (`play-services-mlkit-face-detection`) | Same | About 0.8 MB | Downloads the model through Google Play services at runtime. Not possible offline. |
| MediaPipe Face Landmarker with a bundled `.task` file | 478 points, including irises | About 4 MB of model plus a 9–10 MB native library per ABI | Largest option. The only one with iris landmarks. |
| Apple Vision (`VNDetectFaceLandmarksRequest`) | Jaw, brows, eyes, lips, nose, pupils | None, part of iOS | iOS only. |

## Decision

- **One local Expo module, two detectors.** `apps/mobile/modules/granea-face-landmarks` exposes `detect(uri)`. On Android it runs ML Kit face detection with the bundled model in accurate mode with all contours. On iOS it runs Apple Vision. Both run fully on the device.
- **A neutral result.** Each platform returns normalized polylines per region. `face.ts` joins them into rings, validates them, and keeps the largest face that has every region. The two detectors disagree on point counts, on which eye is "left", and on whether the outline is a full oval or only the jaw, so the geometry code depends on none of that.
- **One scan per photo, on the preview.** The 1280 px preview is scanned once and the landmarks are stored on the photo as `Photo.face`, as coordinates normalized to the photo and rounded to four decimals (about 2 KB of JSON). `null` records that the photo shows no face. The file is decoded without EXIF rotation, the way Skia draws it.
- **The face belongs to the photo, the makeup to the look.** `Edit.makeup` holds only settings: an optional look id, a global strength, and a colour and amount per part. Copying an edit and saving a preset carry `Edit.makeup`. They never carry `Photo.face`, so pasted makeup lands on the target photo's own face. A photo that receives makeup before it was scanned is scanned in the background by `useFaceScans`.
- **Makeup is a shader on the source photo.** `makeupShader.ts` wraps the photo before the composition, develop, and edit shaders, in preview and in export. Landmarks are in photo coordinates, so crops, rotations, and perspective need no extra math, and filters grade the makeup together with the skin. Shapes are analytic (polygon distance for lips, eyes, and brows, soft ellipses for cheeks and eyelids, soft strokes for contour and highlighter) with sizes in units of the distance between the eyes. The pass reads the photo once per pixel and returns early outside the face, so it is not a spatial layer and has no entry in `spatialEffects.ts`.
- **Format version stays at 2.** `Photo.face` and `Edit.makeup` are optional fields, validated in `libraryCodec.ts` and `editCodec.ts`. Libraries written before this change decode unchanged. A damaged face is dropped and the photo is scanned again.

## Consequences

- The Android app grows by an 8.5 MB native library on arm64 (5.4 MB on armeabi-v7a) and 3.2 MB of models, about 6 MB compressed. The iOS app does not grow.
- ML Kit registers its detectors through reflection. R8 strips the registrar constructors in release builds, so the module ships a consumer keep rule. Without it debug builds work and release builds fail every scan.
- ML Kit brings Google's `datatransport` logging library and the `ACCESS_NETWORK_STATE` permission into the Android manifest. It cannot upload anything, because release builds have no `INTERNET` permission, but it is code that tries to. MediaPipe would avoid it at about twice the size.
- An older build that opens a library written by this one keeps the photos and drops the makeup settings and faces on its next save, as with any optional field.
- Neither detector used here reports irises on Android, so coloured contact lenses need MediaPipe or an estimate from the eye outline. Lashes are not drawn either: they need textures or strokes that follow each lid, not a flat shape.
- Shapes are placed from landmarks alone. Hair or a hand over the face is tinted like skin, and strongly turned faces get approximate contour strokes.
- The two detectors place landmarks slightly differently, so the same photo can look slightly different on Android and iOS. Within one device, preview and export always agree because both use the stored landmarks.
- A scan failure is remembered for the session only. A build without the native module shows a message in the makeup panel and renders photos without makeup.
