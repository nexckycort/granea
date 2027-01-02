# Painted mask coverage

Continues [Regression coverage](regression-coverage.md), which describes the device and the setup of the scripts.

```sh
# Retrato.jpg unedited. Paints 48 strokes, restarts the app and leaves the photo as it was.
node scripts/e2e/android-painted-masks.mjs
```

| Feature | Integration coverage | Device coverage and remaining gaps |
| --- | --- | --- |
| Painted masks were not drawn after opening a photo with two long ones, and each slider step replayed every stroke | area-cache.test.ts runs the real preview hook with up to six masks of 60 strokes, with a minimal React and a fake image. It checks that the masks are shown, that sliders replay nothing and that moving one while the masks load does not start again. It also covers a cache full of finished areas, two photos in turn, overlapping, failed and interrupted requests, undo, and the pixels of every stroke in order. It fails without the fix | android-painted-masks.mjs has not been run. It needs an unlocked, onboarded Spanish Android phone with a release build. Unverified: how long a stroke takes on a phone, a library grid with many painted photos, and iOS |

See also [cutout coverage](regression-coverage-cutout.md).
