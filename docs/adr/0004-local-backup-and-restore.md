# 4. Back up and restore through one local file

Status: accepted, 2026-12-23

## Context

Granea keeps everything in private storage and has no network access, so reinstalling the app or changing phones loses the library. Libraries can take several GB on phones with little memory. A backup file comes from outside the app, so none of it can be trusted.

## Decision

- **One ZIP file without compression.** The photos are already compressed. The first entry is `manifest.json` with the date, app version, library version, photo count, and the path and size of every other entry in order. Granea can show it without reading the photos. Any ZIP tool can open the file.
- **Strict reader.** Granea only accepts what its writer produces: stored entries, in the order of the manifest, with the declared sizes and correct CRC-32 checksums. Paths are limited to known folders and a small set of characters. This rules out path traversal, links, duplicates, compressed bombs, and extra or missing entries. An archive that another tool repacked is rejected.
- **Local module.** `modules/granea-backup` streams the archive with 256 KB buffers. JavaScript handles the manifest and the library file, never photos. Android writes straight to the document the user creates. iOS writes the file in the cache and moves it to the chosen place, so it needs that space for a moment.
- **Separate version.** `manifestVersion` covers the container. The library inside keeps `libraryVersion` and goes through `decodeLibrary`, so older backups are migrated and newer ones are refused.
- **Restore order.** Extract and verify in `granea-restore/`, plan, write `journal.json`, move files to names nothing uses, save the library, and only then replace or delete anything. Automatic saves are held back while the library is swapped.
- **Interrupted restores.** The next clean launch reads the journal before writing. If the saved library is the restored one, it completes the restore. If not, it removes the moved files. A recovered or damaged library settles nothing until a clean launch.
- **Merge by default.** A photo is the same when its original has the same bytes. If the device's history contains the edit of the backup, the photo stays as it is. If the backup continues from the device's edit, the photo catches up. If both were edited apart, the backup's version is added with a new id. Files with the same name and other bytes get a new name, which is also changed in edits, negatives, projects, rolls, and collages. Restoring the same backup again adds nothing.
- **Preferences.** Merging keeps the device's settings unless all of them are still the defaults. Preset favorites are joined.
- **Replace.** It needs an explicit confirmation and a backup without damaged records. It deletes files only after saving the new library and making it its own backup copy, and never while preserved copies exist.

## Consequences

- A restore needs free space for the whole backup besides the current library.
- Creating a backup reads each file twice, because a stored entry needs its checksum before its bytes. The second read usually comes from the page cache.
- The file is not encrypted. The screen says so.
- Work stops if the system closes the app. There is no background service, so the screen stays on and asks to keep Granea open. A document left half written by a killed process is rejected as incomplete.
- Preserved copies of damaged libraries (`corrupt-*.json` and `dropped-*.json`) are not included.
- Collages are copied by path without knowing their format. If a collage with the same path has other content, merging keeps the one on the device and reports it.
