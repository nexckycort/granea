# Camera and widget coverage

Continues [Regression coverage](regression-coverage.md).

| Feature | Integration coverage | Device coverage and remaining gaps |
| --- | --- | --- |
| Holding a camera marks it as a favorite | camera-wheel.test.ts: the gesture marks the camera under the finger in the wheel and in the list, without selecting it, and shows the heart | android-camera-favorites.mjs. Not run yet. Not checked: iOS, TalkBack and VoiceOver |
| Viewfinder format gesture, ruler and minimal mode | viewfinder.test.ts covers the steps, the preferences, the full screen ratio and where the grain ruler starts | android-camera-layout.mjs opens the lights at full screen, where the list once pushed the shutter out. Holding and sliding was checked by hand on a Xiaomi 2107113SG with Android 14. Not checked: iOS, TalkBack and VoiceOver |
| Organic grain and camera lights | camera-lights.test.ts compares the old grain and leak with the released shader, the viewfinder with the saved photo, and the placements of each light. image-quality.test.ts compares preview and export | Front camera of the same Xiaomi: the light follows the scene, matches the saved photo and does not lower the frame rate. Not checked: iOS, Mali GPUs, landscape, deferred rolls |
| Colombia looks | looks.test.ts pins the older presets, blends curves and hues by intensity and checks skin tones | Applied by hand on the Xiaomi. No night photo was available for Candelaria |
| Photo details and the Granea album | photo-details.test.ts and gallery-album.test.ts, with a simulated photo library | Checked by hand on the Xiaomi: one JPEG lands in Pictures/Granea without a prompt. Not checked: iOS, above all saving after full access was refused, Android 9 and 10, HEIF and PNG |
| Photo widget | widget.test.ts and photo-widget.test.cjs | Needs a launcher with widgets and 13 imported photos. Checked by hand on an API 35 emulator: rotation, sizes, opening a photo, deleting, removing the widget. On a Xiaomi 2107113SG with Android 14, release build: adding it from Preferences with its confirmation, since MIUI places it without showing anything, and opening its photo. Unverified there: several photos taking turns, and a refused MIUI shortcut permission, which leaves the button without an answer. The iOS extension has never been compiled. See [Widget](widget.md) |
