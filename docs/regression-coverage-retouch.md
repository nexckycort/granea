# Retouch coverage

The requirements of the device flows are in [Regression coverage](regression-coverage.md). This one needs only the bundled portrait and saves nothing. Use a low-end or mid-range phone, where the search takes seconds.

```sh
node scripts/e2e/android-eraser.mjs
```

| Incident | Integration coverage | E2E coverage | Remaining gap |
| --- | --- | --- | --- |
| Erasing an object, or healing a spot, froze the screen while the copies were searched | retouch-search.test.ts compares scenes and holes of every kind with a frozen copy of the released search. It also checks that a slow clock gets its turns during the whole search, and leaves in the middle of erasing and of healing. The turns and the healing fail with the released code. pause.test.ts checks that the search never waits for a timer: the first version of this fix did, and took two to four times longer than main on that phone | android-eraser.mjs erases, leaves in the middle, undoes and redoes. Not run yet. A separate benchmark on Xiaomi 2107113SG, release build, erased a hole of 72 cells in 1.2 s with a longest pause of 71 to 90 ms, and main took 3.9 s with one of 1.5 s | The merged version on a phone, iOS, and holes that fall back to the search on the GPU, which did not change |
