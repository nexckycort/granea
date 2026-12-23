# 5. HEIF export and optional HDR in JPEG

Status: accepted, 2026-12-23. The Android code compiles, and nothing here has run on a device yet. The iOS code has not been compiled.

## Context

Exports were JPEG or PNG. HEIF takes less space at a similar quality, and phones already store photos in it. Photos with a gain map (Ultra HDR JPEG on Android 14 and later, Apple gain map HEIC and JPEG) lost it on export, because the renderer reads the SDR base and writes 8 bits per channel in sRGB.

Skia has no HEIF encoder on either platform. Exports must not need more memory than before: a 36 MP photo already takes 144 MB in the export buffer.

## Decision

- **One local Expo module.** `apps/mobile/modules/granea-photo-encoder` receives the finished pixels. The renderer hands them over before the copy that a Skia image needs. Pixels go to native code once per photo, and `unload` gives the memory back at once instead of waiting for the Java garbage collector.
- **HEIF on Android, with the HEVC encoder of the device.** The module converts and encodes tiles of 512 px straight from the export buffer and joins them with `MediaMuxer` (API 28, the minimum version of the app). `androidx.heifwriter` does the same with the whole photo copied to two direct buffers and a byte array, or to a bitmap and a texture limited by the GPU. That does not fit phones with little memory at 36 MP. No dependency or permission is added.
- **HEIF quality on Android is 0.8 of the JPEG value.** On the Android emulator an 11 MP portrait took 2.06 MB as HEIF at 95 against 1.47 MB as JPEG, and 1.20 MB at 81 with 0.6 dB less. Encoders without constant quality get 1.5 bits per pixel at 100. That rate has not been measured on a phone.
- **HEIF on iOS, with ImageIO.** The pixels are copied once, as the JPEG path does.
- **HEIF is offered only when the device reports an encoder** for tiles of 512 px in 4:2:0. Otherwise the export settings say that it is not available. A saved preference for HEIF stays in the library and exports JPEG on a device without it. If encoding fails, the export stops with an error instead of changing the format in silence.
- **Color.** Output is 8-bit SDR in sRGB. iOS embeds the sRGB profile. Android has no color constant for sRGB in video formats, so files are marked as full range BT.601 with 625-line primaries, whose red and blue match sRGB and whose green is very close. Viewers that manage color can show a small difference.
- **Even sizes.** 4:2:0 color needs even sides, so an odd side is rendered one pixel smaller.
- **Metadata.** The file has none of the original's, like JPEG and PNG. The pixels are already upright, so no orientation is written.
- **"Conservar HDR" is opt-in, for JPEG on Android 14 or later.** The module reads the gain map of the original. The renderer moves it through the same shader as the photo, with an edit that holds only crop, rotation, flip, straighten and perspective. The module then attaches it to the exported base with `Bitmap.setGainmap` and writes Ultra HDR. The gain values, offsets and capacities are copied unchanged.
- **HDR is kept only when the map still describes the photo.** `gainMapEdit` accepts geometry and global tone changes of up to 25 points, filters included. Any curve, color band, layer, mask, control point, retouch, makeup, grain, vignette, stamp or signature exports SDR. The written file is opened again, and if Android finds no gain map in it, the photo is exported by the usual SDR path. The result dialog says how many photos kept their HDR.

## HDR on iOS

Left out. `supportsGainMap` returns false and the setting is hidden. The parts that need a Mac and an HDR iPhone before it can ship:

1. Read `kCGImageAuxiliaryDataTypeHDRGainMap` (and `kCGImageAuxiliaryDataTypeISOGainMap` from iOS 18), and rotate it by the EXIF orientation.
2. Write it with `CGImageDestinationAddAuxiliaryDataInfo`. Apple's own format also needs the headroom from the camera's maker note, which exports drop with the rest of the metadata. Without it the system cannot know how bright the map is, so the file would claim HDR and show it wrong. The ISO format carries its own headroom.
3. Keep the original on import. HEIC photos are converted to JPEG when they are imported, which already loses the map.

## Consequences

- Only JPEG originals can keep HDR. HEIC photos lose their gain map on import on both platforms, and copies made by the retouch tools have none.
- HEIF files are always SDR. No output is 10-bit.
- Reading a gain map decodes the original once more, at up to 16 MP and before the render starts, so the two do not overlap.
- An HDR export needs a bitmap of the whole photo, the same as the copy of a regular JPEG export.
- Library version 11 adds the HEIF value and `settings.keepHdr`.
