# 1. Store the library in a versioned file

Status: accepted, 2026-12-20

## Context

Library metadata lived in one AsyncStorage row, `granea.library.1`. The audit found three ways to lose it:

- A failed read left the app with an empty library, and the next save overwrote the saved one.
- A 3D LUT table took about 192 KB of base64 and was repeated in every history step. One photo with a LUT and 80 steps serialized to 15.6 MB. Android limits an AsyncStorage row to about 2 MB on read and the default database to 6 MB.
- Paths were absolute. iOS can move the app container on update or restore.

## Decision

- **File storage.** The library is stored as JSON in `granea-library/library.json` under the document directory. Each write goes to `next.json`, the current file is copied to `backup.json`, and then `next.json` replaces the current file.
- **Load order.** Loading tries the current file, then the backup, then the legacy AsyncStorage row. Unreadable files stay in place, so every launch gives the same answer.
- **Preserved copies.** Content that cannot be decoded, or from which records were dropped, is copied once to `corrupt-<key>.json` or `dropped-<key>.json`. A legacy row is removed only after a migration that dropped nothing.
- **Newer format.** A library written by a newer build is treated as unreadable, not as damaged.
- **No overwrite after a failed load.** When saved data exists but cannot be read, the app keeps running and does not write.
- **Format version 2.** It stores paths relative to the document directory and keeps each LUT table once in a `luts` map, referenced from layers as `@lut:<key>`. `libraryCodec.ts` decodes versions 1 and 2 and validates each record, dropping invalid records one by one.
- **Write coalescing.** Writes are debounced, serialized, and flushed when the app leaves the foreground.
- **Grid thumbnails.** Photos carry an optional `thumb`, a JPEG whose short side is 480 px, used by the library grid and small rows. Adding an optional field keeps format version 2. Photos without one get it in the background after load. In that pass the preview is also rendered again from the original, because builds before this change could render the preview while the original was still being copied, which left truncated previews of large photos.

## Consequences

- One photo with a LUT and 80 history steps serializes to 254 KB instead of 15.6 MB.
- The whole library is still stringified on each save. A very large library, such as 200 photos with full histories (about 10 MB), costs tens of milliseconds on the JavaScript thread per debounced save. The next step would be one file per photo.
- The background pass leaves the old preview unreferenced, and the next sweep removes it.
- Files of deleted photos are removed at the next launch. The sweep skips anything referenced by the saved library or written in the last hour.
- The sweep does not run while a preserved copy exists, when the library is empty, or when it would remove more than half of the files.
