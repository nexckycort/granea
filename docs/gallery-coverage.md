# Gallery regression coverage

## Photo selection

`photo-cells.test.ts` checks that unchanged cells keep their props and that taps and long presses use the current selection. On a low-end Android phone, select and deselect photos in the roll, albums and favorites. Check selection marks, TalkBack actions and the transition to the editor. Render counts and frame times have not been measured on a release build.

## Thumbnail fallback

`thumbnail.test.ts` checks fallback order, late errors, reuse of known failures and recovery when the thumbnail is replaced. The following device scenario is pending. Load counts and memory have not been measured.

## Thumbnail recovery

Use a disposable Android debug library with access to the app cache and documents, one identifiable imported photo without edits, and enough photos to scroll it off screen.

1. With Granea closed, replace only the test photo’s derived `-thumb.jpg` with invalid bytes. Keep its preview and original intact.
2. Open the roll. Check that the correct photo appears from its preview while the thumbnail is rebuilt.
3. Scroll several screens away and back. Open the same photo and return. Check that neither a different photo nor a persistent error appears.
4. Verify that the saved record references a new readable thumbnail. Reopen the library and confirm the same photo appears. Repeat with rapid scrolling during repair to check late errors.

## Launch with a large library

The app froze for 0.5 s with 1,000 photos and 3.7 s with 5,000 at every launch, while it looked for photo files that nothing uses. `orphan-sweep.test.ts` runs the real sweep on a fake disk. It checks that only unreferenced files have their date read, with and without the native list, and that a restore, an undo, an import or a damaged library that appears while the folder is listed keeps its files. `state-transitions.test.ts` covers the order of the save and the sweep.

`android-orphan-sweep.mjs` leaves old and recent files in the photo folder and opens the app. It needs an emulator that allows adb root and a library with the samples. It has not been run. To check the freeze, scroll the roll right after a cold start of a release build with several thousand photos. iOS has not been checked.

## Import of large photos

`preview-decode.test.ts` runs the real import and repair with a decoder double. It checks that previews are decoded within 1280 px, that originals and converted HEIC photos keep every pixel, and the fallback for a copy that cannot be decoded. `collage-projects.test.ts` checks the same bounds for collage photos. The doubles cannot show rotation, color or memory, so this device scenario is pending on Android and iOS.

Use a release build on a phone with 4 GB of memory or less, and a disposable library. Prepare a 48 MP and a 108 MP JPEG, a JPEG with EXIF orientation 6, a PNG with transparency, a WebP, a HEIC in portrait and a photo below 1280 px.

1. Import them together. Check that every photo appears upright, with its proportions, and that Granea does not restart. Record the peak memory of the process.
2. Open each one and compare the preview with the exported photo. Check colors, the transparent areas and that the export has the pixels of the original.
3. Add the 48 MP photo from the device to a collage and save it at 3x. Check that it is sharp and upright.

## Several photos imported at once

`import-batch.test.ts` checks the queue with 0 to 1,000 photos that finish out of order: at most three run at once, a photo that decodes every pixel runs alone, and a cancelled import waits for the ones already started. `import-photos.test.ts` runs the real import with a decoder double. It checks the order of the photos, of their dates and of the failures, the photos encoded again, the RAW negatives and that no file is left over. The doubles cannot show memory, so this scenario is pending on Android and iOS.

Use a release build on a phone with 4 GB of memory or less, and a disposable library.

1. Import 12 JPEG photos of 12 MP, 6 of 48 MP and 3 of 108 MP, each group on its own. Record the time and the peak memory of the process, and compare them with the previous version.
2. Import two HEIC photos, two progressive JPEGs of 48 MP and two PNGs between other JPEGs. Check that Granea does not restart and that the peak is no higher than with one of them.
3. Import 30 photos and cancel near the middle, first with the button and then with Back. Check that the roll keeps the photos already imported, in the order they were picked.
4. Import photos into an open album, and share several from another app. Check their order and the selection.
