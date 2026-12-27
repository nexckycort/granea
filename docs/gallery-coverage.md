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
