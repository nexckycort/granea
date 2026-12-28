# Audit regressions

Use a disposable library with two portraits (one with two detectable faces), a second app that can share a JPEG, a placed Granea widget and a backup destination. These device scenarios are pending on Android and iOS. The automated model checks are in `apps/mobile/tests/audit-regressions.test.ts`.

- Retouch only the second face. Save a preset from the export screen and again from the library. Apply each to a new portrait before and after restarting. The main face should receive the same settings both times.
- Enter a draft on the feedback screen. Share a JPEG into Granea and choose to wait. Open the widget while the draft is still present. Verify the text remains and the import is offered on returning to the library. Repeat during a long backup and verify that the backup completes.
- With a local diagnostic test receiver and no network upload, cancel a multi-photo export while rendering. Verify that the receiver stays empty and any photos already saved remain available. Trigger a genuine export error as a positive control.
- With a test writer that throws synchronously on the first attempt, edit a collage and retry saving. Reopen it and verify the latest change survived.

The following Android scenarios need a Spanish QA build and a non-private portrait named Retrato.jpg. Neither was run on a device. Start with an unedited portrait for the border check. For cancellation use a large portrait on a slow device so Back arrives during PNG creation.

```sh
node scripts/e2e/android-paste-border.mjs
node scripts/e2e/android-cutout-cancel.mjs
```

[Camera, roll, collage, RAW and web scenarios](../scripts/e2e/camera-collage-regressions.md) are pending on device and in a browser.
