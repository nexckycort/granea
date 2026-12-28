# Painted stroke coverage

Continues [Regression coverage](regression-coverage.md), which describes the device and the setup of the scripts.

```sh
# Release build, Retrato.jpg unedited. Paints a long, wide stroke and cancels it.
ANDROID_SERIAL=serial node scripts/e2e/android-wide-stroke.mjs
```

| Incident | Integration coverage | Device coverage | Remaining gap |
| --- | --- | --- | --- |
| Painting a long, wide stroke on a local mask blocked the editor, and photos with many strokes took seconds to show their masks | stroke-raster.test.ts compares 4,900 random strokes byte by byte with a frozen copy of the released function, plus strokes of 96 points at 512 × 384. It also requires a long, wide stroke to take less than a fifth of the time of that copy, and that check fails without the fix | Called directly on a Xiaomi 2107113SG, release build, without the interface: a stroke of 96 points with brush .3 went from 1.7 s to 34 ms, and 60 strokes of 20 points with brush .05 from about 2.8 s to 0.24 s, with identical bytes. android-wide-stroke.mjs has not been run | The interface: run android-wide-stroke.mjs on an unlocked, onboarded Spanish phone, on a build with the fix and on one without it, to confirm its limit of 800 ms. All of iOS |
