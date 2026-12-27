# Backup and restore fault scenarios

Use isolated debug builds with test data on Android and iOS, the rebuilt backup module, a local document picker, and debugger access to the app sandbox. Use a fresh sandbox per scenario. Faults must affect only the named operation. Do not inject failures on a personal library.

## Unreadable project directory

1. Save a project and open Settings → Backup. Deny directory enumeration on the existing granea-projects folder while keeping its metadata readable.
2. Create a backup. Expect a read error before the destination picker and no success message. Check that the project is still present.
3. Restore permissions, leave the optional RAW folder absent and retry. Save the archive, restore on an empty test device and open the project.

## Colliding photo identifiers

1. Import a test image on device A and save a creative project with its photo ID as the name and a caption. Use the same image for a sticker. Create a backup.
2. In a second test installation seed a different photo with that ID. In Settings → Backup choose the archive and merge.
3. Reopen the project. The main image and sticker must show the source photo. Its name and caption must remain byte-for-byte unchanged. Both photos must remain visible after a restart.

## Saved library with an interrupted finish

1. Back up a library. Add a project to the source without changing any photos, then create another backup. Restore the first archive on the target.
2. Merge the second archive. Inject a one-time I/O failure when applying preferences after the library commit. Expect a warning that the library was saved with steps pending, with no completion message. Confirm granea-restore/journal.json and commit.json still exist.
3. Stop the app. Inject an I/O error only for reading commit.json and relaunch. Confirm the journal and the newly moved project remain. Repeat with a truncated marker, preserving the original for the next step.
4. Restore the valid marker, remove the fault and restart. The project must open, preferences must apply, and granea-restore must disappear. Restart once more to verify there is still exactly one project.
