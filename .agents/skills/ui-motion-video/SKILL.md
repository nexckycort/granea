---
name: ui-motion-video
description: Create or review animated demos of mobile apps, websites, and SaaS products, plus teasers, stories, and reels, with a 3D phone, laptop, or browser window, an accurate replica of the interface, motion blur, music synced to the cuts, deterministic MP4 rendering, and a matching cover image. Use this skill to show how user interactions change the result on screen.
license: MIT
compatibility: Linux or macOS. The setup script downloads Bun, FFmpeg, and Chromium when they are missing.
metadata:
  author: nexckycort
  version: '1.1.0'
---

# Animated product videos

## Choose the approach

- **3D device film** (`assets/device`, default for launches and product demos). A modeled phone, laptop, or browser window flies through the frame, with real motion blur, full-bleed photos, and large type. Read [references/device-film.md](references/device-film.md) before planning the shots.
- **Projected interface** (`assets/ig.html` and `scripts/render.ts`). One HTML interface fills the frame in perspective. It suits short unbranded teasers and close-ups of a single control. The sections below describe it.
- **Cover image** (`scripts/cutout.ts`). A still in which the subject steps out of the 3D device. Follow the Cover section of [references/device-film.md](references/device-film.md).

When the user shares a reference video, first extract two frames per second into contact sheets and list its cuts. Write down the shot list, tempo, and what makes each shot work, then plan at least one moment that the reference does not have. Never copy its photos, copy, or brand.

When the product already has a published video, watch it first and list what changed since then: release notes, merged work, logo, colors, and fonts. Take the brand from the current source, not from the old video. Show every important change, and do not reuse the previous opening line, structure, or layout. Leave out years and dates that would age the video.

## Plan the visual story

Identify the result that will spark curiosity, the action that produces it, and where the video will appear. For an unbranded teaser like the Granea Instagram story, default to a vertical 1080 × 1920 video at 30 fps lasting about 20 seconds. Leave out the audio track, product name, logo, and download prompt so the creator can add music in Instagram. For a branded launch, tailor the ending and sound to the brief.

Open with the result or a recognizable transformation. Keep the same photo and focal point as you enter the editor. Show the effect of each gesture and give viewers time to read the control and see the result. Compose the last shot so it flows into the first when the video loops.

Build energy with eased camera moves, selective close-ups, coordinated crops, a fan of prints, or a mosaic that converges on one image. Avoid flashes, rapid color changes, repeated zoom pulses, and sudden changes in full-frame brightness. When using music, sync key actions to the beat and leave room for visual pauses.

## Build the scene

- Check the replica against current product code and screenshots. Overlay a native screenshot at the same scale to compare typography, spacing, icons, and control states. Use authorized photos and keep personal data out of the frame.
- Separate the interface, content, and camera. Recreate controls with HTML, CSS, and SVG. Use `perspective`, `transform-origin`, and rotation to guide attention. For more complex 3D shots, map rendered layers onto separate planes. Keep text and the active control sharp.
- Implement `window.draw(t)` using absolute time in seconds. Recompute positions, selections, crops, filters, opacity, and visibility on every call. Wait for fonts, images, and nested scenes before returning each frame. Avoid dependencies on previous frames, wall-clock time, or unseeded randomness.
- Prefer images rendered by the product itself when visual accuracy matters. Verify that the product supports each interaction. Disclose simulated filters or camera captures when delivering the video.

## Project the DOM into 3D

The first pass captures the 2D interface as a PNG at `t = frameIndex / 30`. The second pass maps that PNG onto a Three.js plane as an sRGB texture, projects it through a perspective camera, and varies blur with distance from the focal plane. FFmpeg receives frames in order even when multiple pages render in parallel. Disable the example's CSS rotations when controlling all perspective through Three.js.

1. Plan each shot's timing, gesture, focal point, visible result, and transition. Animate the cursor in interface coordinates before projection. For tactile audio, use the same virtual clock to trigger a tick each time the cursor crosses a dial mark.
2. Use `SAVE_UI=1` during previews to save the PNG before projection. To compare it with a native screenshot, match framing, pixel density, photo, and control state. Disable camera transforms in the scene. Run `magick compare -metric RMSE native.png replica.png diff.png`. Exit code 1 indicates differences. Inspect the difference image by region, adjust the replica, and repeat. Only claim pixel accuracy when a comparable reference supports it.
3. From the production folder, run `sh <skill>/scripts/run.sh serve` and open `http://127.0.0.1:8765/studio.html`. Load a preview PNG and adjust pitch, yaw, roll, zoom, focus, and aperture on the still frame. The studio does not save changes automatically. Copy the values into `camera.ts` in chronological order and check the interpolated frames. Stop the server when finished.
4. Match the plane's aspect ratio to the viewport. When changing formats, update `render.ts`, `studio.html`, shader resolution, and scene dimensions together. Check rotated shots for exposed edges. Set aperture to zero for front-facing shots with small text.

## Render and review

The example recreates the Granea teaser. Run the commands from the Granea project root so the new production folder can resolve relative paths to photos and fonts. For another product, replace the assets and interface. The timeline in `ig.html` selects shots from `ig-editor.html` for the camera and adjustments and `stage.html` for the preset editor.

Run `sh "$skill/scripts/setup.sh"` once on Linux or macOS. It installs whatever is missing among Bun, FFmpeg, and Chromium. Every script is TypeScript, and `run.sh` starts it with those tools. Granea's Inter fonts come from the dependencies in `apps/mobile`. The renderer controls Chromium through `Bun.WebView`, which needs Bun 1.5 or later. Set `CHROME` to use another Chromium executable.

```sh
skill=.agents/skills/ui-motion-video
out=$(mktemp -d ./teaser-XXXXXX)
cp "$skill"/assets/*.* "$out/"
echo '{"private":true}' > "$out/package.json"
(cd "$out" && sh "../$skill/scripts/run.sh" bun add three@0.187.0)
SAVE_UI=1 sh "$skill/scripts/run.sh" render "$out/ig.html" "$out/preview.mp4" 20 0.5 3 7 12 15 17 19.9
sh "$skill/scripts/run.sh" render "$out/ig.html" "$out/story.mp4" 20
sh "$skill/scripts/run.sh" review "$out/story.mp4"
```

Extra timestamps produce preview images only. Inspect cuts, readability at phone size, and platform safe areas. The full render produces a silent MP4. If the brief calls for audio, mix it afterward and check duration and peak levels. To change one section of a finished video, follow the Fix a finished video section of [references/device-film.md](references/device-film.md). Preserve previous versions.

Open the contact sheet generated by `review.ts`. Check the metadata, continuity, and flagged frames. The average-brightness check can miss localized flashes, so also watch transitions in motion. Fix jumps, missing assets, or clipped labels and render again. Say that you checked levels and timing but could not listen to the sound. Deliver the video, identify simulations, and retain editable sources. Publishing requires authorization.
