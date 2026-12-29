# Data recovery and privacy audit

Use an isolated, offline QA installation with a disposable library on Android and iOS. The following device scenarios have not been verified on hardware. Fault injection requires a debug build and a debugger. Never damage a personal library to test recovery.

- [Backup and restore](../scripts/e2e/backup-recovery.md) covers failed directory enumeration, a journal marker read error, a pending restore and a photo ID collision. See backup-recovery.test.ts, backup.test.ts and the native archive checks. Swift checks require Xcode.
- [Sharing and diagnostics](../scripts/e2e/privacy.md) requires two distinct pictures and a test Nexo key. The privacy.test.ts harness replaces sharing, networking and storage. The separate android-feedback.mjs flow sends real feedback and requires a connected QA build.
- **Collage recovery**. Save a board with picture A. Replace it with B, save, close and reopen the list. With the app stopped, check that the backup still references A, then truncate only the primary project JSON in the test container. Reopen the board. A must be visible with no missing-frame warning. Also check that deleting the board releases its files. See collage-projects.test.ts.
- **Retouch at the edge**. Use a square test image, open Borrar, draw a long stroke and touch the last column away from it. Repeat on the bottom row. Verify that the edit completes, exports and can be undone. Use a debugger to confirm the working grid has odd dimensions. retouch-rebuild.test.ts exercises both axes at 101 × 101.
- **Import size limits**. In Files choose a HEIC larger than 150 MP without picker dimensions. Verify rejection before conversion, no library entry and no partial JPEG. Repeat with a small reported size and oversized decoded output, then import an ordinary HEIC. See tools/capture-date-integration.mjs.
- **Android QA isolation**. Set GRANEA_PACKAGE to a secondary test build. Run android-people.mjs, android-raw.mjs and android-recovery.mjs with their respective fixtures. Check that cold restarts return to that same package. Only use a disposable emulator for the release face check. Exercise both the APK-only and explicit --serial forms.

## Launch without changes

Every launch wrote the whole library twice, although nothing had changed. Now a library that loads cleanly in the current format is only copied over its backup, before the sweep of unused files. `tools/library-launch.mjs` runs the library hook with the real storage and writer on a disk in memory: an unchanged library, an older version, a damaged main file, damaged records and a first launch, and a backup newer than the main file. It also stops the process after every change to the disk, and halfway through each write, then opens the app again: no photo loses its files and the backup is repaired. `state-transitions.test.ts` covers a copy that fails.

`android-clean-launch.mjs` checks on a device that the library file stays the same and that the backup matches it. It needs an emulator that allows adb root and has not been run. iOS has not been checked.

## Interrupted library recovery

The library launch integration test runs the storage and startup hook with an isolated filesystem. It covers a complete staged save after both committed files failed decoding, precedence of the good backup and a truncated staged save.

Device scenario, not yet run. Use a disposable Spanish debug installation on Android or iOS with two test photos. Stop the app and copy its valid library.json to next.json in granea-library. Truncate library.json and backup.json in that test container. Reopen and check for Biblioteca recuperada, both photos and the two preserved corrupt copies if the damaged contents differ. Restart and check both photos again. Repeat with a valid backup and confirm it wins. With all three files truncated, verify read-only mode and that the damaged originals remain intact.
