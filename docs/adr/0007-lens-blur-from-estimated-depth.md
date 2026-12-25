# 7. Blur by distance with a bundled depth model

Status: accepted, 2026-12-25

## Context

Granea gets a lens blur for any photo, imported ones included. It has to know how far each place is, on the device and without a network, and on mid-range Android phones. Lights should turn into discs with the shape of an aperture, the subject must not glow into the background, and the preview must match an export of up to 50 MP.

## Decision

### Depth

- **Depth Anything V2 Small, on the runtime that already ships.** Its code and weights are Apache 2.0. The larger versions are non-commercial. It runs through MediaPipe's image segmenter, like the hair and sky models, so there is no second native library and no new class for R8 to keep.
- **4-bit weights in blocks, 16.9 MB.** An 8-bit model is closer to the original but takes 26.7 MB. One 4-bit scale per row bends the maps visibly. The sources, hashes, steps and errors are in the [models README](../../apps/mobile/modules/granea-face-landmarks/models/README.md).
- **Nearness, not metres.** The model gives the inverse of the distance up to an unknown scale and shift. The radius of a thin lens' circle of confusion grows with the difference of inverse distances, so the shift cancels out and the scale is part of the strength of the aperture. F-numbers are therefore relative and do not reproduce a given lens.
- **The edges come from the photo.** The map is 640 px long. Where it changes abruptly, each place joins the side its colour belongs to. This happens once, when the photo is measured, so rendering does not pay for it.
- **iOS has no model.** It reads the depth of Portrait photos and otherwise separates people with Vision, which gives two distances. HEIC photos are converted when imported and lose their depth, so they use the second way. This code has not been compiled.

### Storage

- **The settings and the map are apart.** `Edit.lens` travels with copied edits, presets and QR codes. `Photo.depth` belongs to the photo and names a PNG under `granea-photos/depth/`. The touched focus is a place of one photo, so sharing and pasting drop it and the target keeps its own.
- **A map names the file it was measured on.** `depthOf` ignores it when the photo has another file, so retouched, developed or replaced pixels are measured again. Versions share the map.
- **Files are never deleted eagerly,** as with [masks](0003-local-masks.md). They are in `referencedFiles`, in collage projects and in backups. A backup that lacks one restores the photo without it.
- **Measured when needed.** Photos whose edit has a lens are measured one at a time in the background, which covers pasted edits and presets. An export measures a photo that is still missing its map. Asking twice for the same photo shares one scan. The model cannot be interrupted: cancelling discards its result and stops what follows.
- **Library version 16.** Older libraries need no change.

### Rendering

- **After cleanup and makeup, before the film.** The lens acts on the light of the scene. Colour, grain, light layers and frames come later and stay sharp.
- **Separate passes over finished images.** Edges of the map, reach of the foreground, highlight recovery, and the gathering of 91 samples each run in their own stage, so no program contains another. A glow adds two tiny ones.
- **Blurred layers at up to 960 px on the short edge.** They hold no finer detail. The last step lays them with their coverage over the full-size photo and blurs barely unfocused places at full detail. This bounds the memory and the work of a large export, whose tiles read the same layers as the preview. Every size is relative to the photo.
- **Nothing sharper feeds a blurred place.** Background discs are cut to the blur of the place they land on, and the pass that recovers highlights skips sharper neighbours. The foreground spills with its own coverage.
- **Only isolated lights are brightened.** A white shirt and a bright sky keep their tones.
- **26 samples in the spatial budget.** That is what the last step reads per output pixel, and it leaves less room for spatial layers.

## Consequences

- The app grows by 16.9 MB on Android, or about 14.3 MB compressed.
- Depth is a guess. Thin branches, glass, mirrors and single strands of hair can end on the wrong side.
- A preview shows the photo without blur until its map loads. An export fails with a message instead of leaving the blur out.
- The lens is not available with two-photo compositions, which have two depths.
- Swapping the model changes how unmeasured photos look. Measured photos keep their map.
- The speed and memory of the model on phones are not known yet. If it is too slow, a smaller input is the first thing to try, and it needs new maps to be compared.
