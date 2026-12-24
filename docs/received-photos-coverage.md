# Received photos: what was checked

Part of [regression coverage](regression-coverage.md).

- Integration: incoming.test.ts checks formats, names, the iOS Inbox, the queue and the whole path from delivery to editor or selection with native modules mocked. receivePhotos.test.ts checks the manifest settings and that native and JavaScript limits match.
- End to end: android-receive.mjs passed on an Android 37 emulator with a release build. The first run found a crash at startup in every build with the module.

Remaining gaps:

- On the emulator, cold and warm starts, coming back to the app, and two photos shared from the file manager worked with a release build. Relaunch from recents and an activity restored after its process died have not been checked. `am` cannot send a list of URIs, so share several photos by hand.
- Cloud providers that download while the photo is copied, a full disk, and photos of 100 MP or more.
- DNG and CR2 files. Granea is offered only when the other app reports an image type. Some file managers report `application/octet-stream` for CR2, and those have to be imported from Granea.
- Android 9 has no callback with the saved state of the activity. A photo could be imported again if the system restores the activity there without going through recents.
- iOS has not been built or run: which apps offer to copy photos to Granea, the cold and warm links, and the Inbox cleanup. There is no share extension, see [release.md](release.md#ios-share-extension).
