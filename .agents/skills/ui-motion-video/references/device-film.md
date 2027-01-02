# 3D device film

One absolute timeline drives everything. `timeline()` in `scene.ts` lists shots as `[function, beats]`, and each function receives the beat since its start. `window.draw(t)` rebuilds the frame from `t` alone, so frames can render in any order and any still can be reviewed without playing the video.

## Structure that works

These come from the Granea launch film (57 s, 95 beats at 100 BPM):

1. **Open inside the action.** Start in a macro of the control while something is already moving, then pull back until the whole phone and the hook line are visible.
2. **Alternate scales.** Follow a phone shot with full-bleed photos, and a wide phone with a macro. Do not leave the phone at the same size for more than four beats.
3. **Turn numbers and features into images.** Fill a numeral with photos and fly through one of its strokes. Enter the rear lens to reach the next shot. Wrap the phone in a film strip that develops, then lay the frames out as a contact sheet.
4. **Show cause and effect.** Move the control and the picture with the same value. On full-bleed looks, begin with the original photo and wipe to the result.
5. **Speed up.** Show the first looks for two beats each and the last ones for one beat.
6. **Close quietly** on a plain background with the icon, name, promise, and where to get it.

The Trimo film (56 s, 120 beats at 128 BPM) adds these:

- **Open with a problem people recognize.** A person hesitates on camera, each filler word is crossed out as it is said, and the next shot deletes them from the transcript. The first frame already shows a complete word.
- **Put the logo on the drop.** Bring in its pieces one by one on the beat over a flat brand color, after darker shots. Save that background for one or two moments.
- **Take the type animation from the logo.** Trimo's mark is cut by a diagonal, so its titles arrive in two halves along that line. Another brand needs another gesture.
- **Use the feature as the transition.** Cuts on the beat teach beat cutting, silences collapse in a waveform, and each template opens inside the next one.
- **Vary the people and the color.** Mix phone shots with full-bleed video of people, and give short series such as masks one brand color each.
- **Finish with a fast list** of the features that did not get a shot, one per beat.

Use two to five words per shot. Pair a roman line with a larger italic accent line. Keep type and phone on opposite sides in 16:9. In 9:16 put type above the phone and call `shade()` so whatever passes behind fades into the background. Pass the color for other backgrounds, as in `render3D(set, time, '#CDFF3D')` and `shade(1, '205,255,61')`.

## Devices

| Factory | Use it for | Extras |
| --- | --- | --- |
| `createPhone` | Mobile apps and responsive sites | `lens`, to fly into the rear camera |
| `createLaptop` | Web apps and SaaS in context | `open(angle)`: 0 is closed, 110 is in use |
| `createBrowser({ address, title, dark })` | Landing pages and shots about the interface alone | `drawBar` draws the same toolbar on any canvas |

`add(factory, canvas)` puts a device on the stage, and the canvas sets the proportions of its screen. A stage can hold several devices, and two of them can share a canvas. Choose which ones appear in a shot with `only()`. All models are generic: do not add the logo or distinctive parts of a real brand.

- **Laptop lid:** the screen is the device's origin and the base turns around the hinge. To open the lid while the base stays still, add `112 - angle` to the pitch of the pose, as `opening` does in `scene-web.ts`.
- **Layers:** `device.panel(area, under)` lifts a card off the page with `lift(height)`. Pass the page color as `under` to fill the hole. Lift three to five cards, one after another. Call `lift` inside `render3D`: panels go back down at the start of every frame, so a shot never inherits the cards of another.
- **Several devices:** drive every screen with the same value so they change together. Bring the smaller device forward with `group.position.z`.
- **Desktop pages in 9:16:** the full page is too small to read. Show the whole device briefly, then stay in macros of one card or control.

## Build

On Linux or macOS, `setup.sh` installs whatever is missing among Bun, FFmpeg, and Chromium, and creates a folder with a working example:

```sh
sh .agents/skills/ui-motion-video/scripts/setup.sh app film   # phone
sh .agents/skills/ui-motion-video/scripts/setup.sh web film   # laptop, browser window, and phone
cd film
./motion serve                                # scrub the timeline in a browser
./motion render-device wide still- 0.5 2.4 5  # stills only
DRAFT=1 ./motion render-device wide draft.mp4 # faster and softer, for checking pace
./motion render-device wide wide.mp4
./motion render-device reel reel.mp4
```

`./motion NAME` runs any script of the skill from the production folder, and `./motion bun add PACKAGE` adds a dependency. Run the setup with permission from the user, since it downloads about 600 MB the first time. Downloads go to `~/.local/share/ui-motion-video` and the Playwright browser cache (`~/.cache/ms-playwright`, or `~/Library/Caches/ms-playwright` on macOS). Playwright only installs Chromium. `Bun.WebView` controls it, on macOS too, so a project renders the same on both systems. If Chromium lacks system libraries, the setup prints the command that installs them. It needs an administrator, so let the user run it.

- **App example:** replace `media/before.jpg` and `media/after.jpg`, which start as sample gradients.
- **Web example:** `dashboard.ts` draws an interface with invented data. Replace it with the product's screens, drawn from its code or captured at 2x, and never present sample figures as real.

The renderer prints the graphics card it found. Without one it draws with the processor, which takes several seconds per frame. `GL` overrides Chromium's graphics flags, `CHROME` selects another browser, and `PAGES` sets how many pages render in parallel.

Use `DRAFT=1` while adjusting shots, cuts, and music. It keeps every shot, the timing, the size, and the frame rate, but draws the 3D scene at half resolution with 8 motion blur passes instead of 28. Combine it with `FROM` and `TO`, in frames, to review one section. In the browser, open `index.html?draft`. Check small text and final sharpness in a full render, and never deliver a draft. Covers ignore `DRAFT`.

- **Interface:** draw it on the `ui` canvas at three times the product's size in points. Take sizes, colors, icons, and strings from the product code. Use real screenshots where the result depends on native code.
- **Poses:** each `device.pose` key is `[time, point on the device, place in the frame, scale, [pitch, yaw, roll]]`. Anchor macros to the control with `device.uv(x, y)`. Interpolation keeps the camera moving through the keys, so put them where the shot should arrive, not where it should stop.
- **Files:** `engine.ts` holds the stage, poses, panels, blur, and cover layers. `phone.ts`, `laptop.ts`, and `browser.ts` are the models, built with `shapes.ts`. `motion.ts` has the easings and animated type. Most productions only change `scene.ts`.
- **Motion blur:** each frame averages 28 renders. If fast spins show separate copies of an edge, shorten `shutter` before raising `samples`.
- **Glass:** Three.js ignores `envMapIntensity` when the environment comes from the scene. Assign `envMap` to the material, or its reflections will wash out the screen.

## Start from a screen recording

A recording of the real app gives exact type, spacing, and animations. Ask for one when the source code is not available.

- **Frames:** extract only the useful ranges as JPEG with FFmpeg at 30 fps, and draw them on a `ui` canvas of the same size. Load them with `onload` and skip `decode()`, since hundreds of decoded full-size frames do not fit in memory.
- **Loops:** play short clips forward and backward so the end of the recording never shows. Skip frames where the content is still fading in.
- **Privacy:** leave out the home screen, names, faces, photos, and unflattering real figures. Redraw the status bar.
- **Missing states:** draw completed, success, or empty states on top of the real frame, copying sizes and colors from the store screenshots. Tell the user which states are recreated and which figures are samples.
- **Cutouts:** illustrations on plain white can be keyed out by brightness. Place them on the brand color, or let one leave the phone on the cover.

## Video clips

Apps about video or people need real footage. `clip.ts` turns a range into JPEG frames, and `clips.ts` loads only the ones each instant asks for, so long scenes fit in memory and renders stay deterministic:

```sh
./motion clip original.mp4 dance 0.5 6   # media/dance, from second 0.5, 6 seconds
```

Call `await openClips()` in `window.ready`, then `cover(g, clip('dance', b * beat), 0, 0, W, H)`. `clip` returns `null` while the frames load: `cover` skips it, and code that reads pixels must return early when `isCollecting()` is true.

- **License:** check it on the page of every clip, since free sites mix free and restricted ones. Delete the restricted ones and keep a list of sources.
- **Brands:** look at the background at full size. `SHARP=mask.png ./motion clip …` blurs what the mask has in black. Check several frames, because the person moves and the mask does not.
- **Framing:** check where the faces are before choosing a crop. Shapes such as hearts and stars hide more than a rectangle, so shrink or move the video until whole faces fit. Keep titles off faces, even if the two formats need different positions.

## Photos

Use authorized photos with at least 2000 px on the long side. Save the author and link of each one in a credits file. Avoid visible brands, ads, and album covers. Crop 16:9 and 9:16 separately around the subject and check both.

For Granea, develop photos with the app's own shaders instead of imitating them with CSS filters:

```sh
bun .agents/skills/ui-motion-video/scripts/granea-looks.ts photo.jpg out.jpg '{"camera":"silver","crop":"16:9"}'
```

To animate a slider, render the value in steps, such as every 4 points, and blend the two nearest images.

## Music and sound

Choose the music before fixing the timeline. `./motion beats song.mp3` prints the tempo, first beat, and energy per bar. Set the beat length from it, start the track so that its fullest section enters on the key shot, and cut on a beat to reach its ending. Check the license and hand over the required credit.

Synthesize shutters, wheel ticks, and sweeps at the same beats as the gestures. Lower the music under them with `sidechaincompress` and normalize to -14 LUFS with peaks at or below -1 dBTP. Also deliver a silent copy.

- **Ending:** do not fade out the middle of a song. Cut on a bar to its real ending with a 12 ms crossfade, under the closing card.
- **Credit:** a CC BY track needs its credit in the video or the description. If the silent copy is for the user's own music, render it without that credit, and tell the user that the version with sound still needs it.
- **Handing over:** with a silent copy, give the tempo, the second of the drop, and the start of the closing card, so another song can be lined up.

## Cover

Compose the cover as its own picture. A frame from the video with type over it looks flat in a feed.

- **Idea:** let the subject break out of the phone. The photo sits in the interface, and a cutout of the person continues past the edges of the device with the same perspective. An object in front, such as a film strip, adds depth and hides where the cutout ends.
- **Contrast:** keep the mood of the video. On a dark background, put a colored glow behind the phone so its black edges and the film strip stay visible, and use the brand accent for the key words. For Granea, use dark tones: the light cream version was rejected.
- **Safe area:** at 1080 × 1920 the profile grid keeps the central 1080 × 1440, from y=240 to y=1680. Fit the title, face, and gesture inside it, then check the crop at 250 px wide.
- **Photo:** choose one where the whole subject is in frame, with the head and elbows uncut. Remove brands from objects. A frame of the video works too: prefer hands that reach toward the camera and a hat or hair that can pass over the top edge.
- **Flat brand color:** when the brand has a bright color, it can fill the cover. A black phone and a dark subject stand out more on it than on black.
- **Groups:** `KEEP="x,y x,y …" ./motion cutout …` keeps what is inside a contour, in photo pixels, to take one person out of a group. Outside the phone leave only the head, arms, and hands. Trace the hands at 200%.
- **Both formats:** make a 16:9 cover for YouTube as well, with the title beside the phone and nothing important in the bottom right corner, where the duration goes.

`window.cover` in `scene.ts` draws the background and title, poses the phone, and stacks the layers from back to front with their shadows. The person is a plane inside the 3D scene, so it always follows the phone's perspective. From the production folder:

```sh
./motion bun add onnxruntime-node
./motion cutout media/after.jpg media/person.png
COVER=1 ./motion render-device reel cover.png
```

Set the photo's x, y, and width in interface points, and use the same values in `drawUI` so the picture on the screen and the cutout line up. `clip` is the y where the person ends, normally the bottom of the viewfinder. To put an object in front, add it to the scene and append a layer to `stack`.

The first cutout downloads a 214 MB model to `~/.cache/ui-motion-video`, or to `MODEL_DIR`. Rotate the photo upright before cutting it out. Inspect hair and edges at 200%.

## Fix a finished video

To change the ending, render only that part and join it without touching the rest:

```sh
./motion splice wide.mp4 1519                      # prints FROM=1505, the nearest keyframe before it
FROM=1505 ./motion render-device wide tail.mp4
./motion splice wide.mp4 1505 tail.mp4 wide-2.mp4  # keeps the original audio and checks every frame
```

If the delivered file was encoded again after the render, encode the tail with the same settings so the quality does not change at the join.

## Review

Render a contact sheet of stills for each format before the full render, with frames from the middle of every transition. Look for type over the phone, exposed edges, reflections that hide the screen, subjects cut by the crop, and readable brands in the background. Take stills in the middle of each beat: on the beat itself, titles are still entering and look broken or missing. Then run `./motion review` on the final files. Cuts in a fast montage are not flashes, but keep full-frame changes under about three per second.
