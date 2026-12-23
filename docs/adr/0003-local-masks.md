# 3. Keep local masks as shapes, strokes, and small distance files

Status: accepted, 2026-12-23

## Context

A photo had at most one radial, graduated, or circular mask. It now needs several, including areas found by the on-device segmentation of the cutout tool (subject, sky, and background) that the user can correct with a brush. Masks have to survive history, versions, and later crops, look the same in the preview and in export tiles, and stay responsive on low-end phones. Existing masks must not change by a single pixel.

## Decision

- **An ordered list with a limit of six.** `Edit.masks` replaces `Edit.mask`. Masks apply in order, each over the result of the previous one. Each costs three uniform vectors and one loop iteration per pixel, and six areas fit in two texture reads. More would need another read in every pixel of every edit with masks.
- **Two coordinate systems.** Radial, graduated, and circular masks stay on the cropped frame, where the old mask lived. Found and painted areas belong to the uncropped photo, so crop, rotation, flip, straightening, and perspective carry them along without extra math.
- **Areas are signed distances.** A found area is an opaque PNG of up to 512 px on its long edge under `granea-photos/masks/`, with the distance to its edge in each pixel. Distances interpolate smoothly at any export size, and feathering, growing, and shrinking become uniforms. The edge follows the colours of the photo once, when the area is stored, so rendering does not sample the photo again.
- **Strokes are data.** Brush corrections are stored as paths in the edit and applied over the file. Undo needs no second file, and the background can share the file of the subject.
- **Files are never deleted eagerly.** History and versions may still name them. They are in `referencedFiles` and only the startup orphan sweep removes them. The exception is the file of a cancelled detection, which nothing has named yet.
- **Masks stay with their photo.** Presets, copied edits, selective paste, QR codes, and recipe files drop them, as they dropped the single mask. The target keeps its own.
- **Shader variants.** Edits without masks compile a program with no mask code. Shapes and areas add their own. None of them adds a sample of the photo, so stage planning does not change.
- **Library version 12.** Older versions turn `mask` into a list of one, in the photo, its history, and its versions.

## Consequences

- Moving a slider changes uniforms only. A stroke rebuilds one area and uploads one texture.
- A preview leaves found and painted areas out until their files load. An export fails with a message when a file is missing, instead of saving a photo without its mask.
- Detail thinner than about 1/512 of the photo, such as single hairs, cannot be selected.
- Changing a composition after detecting an area moves the picture under it. The area has to be detected again.
