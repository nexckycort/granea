# OTA update coverage

| Area | Automated | On a device |
| --- | --- | --- |
| Time between checks, being offline, and saving before the restart | update-refresh.test.ts | Unverified |
| Download of a compatible update or rollback | update-check.test.ts | Unverified |
| Restart notice, the restart itself and launch time | Missing | Unverified on Android and iOS |

The device check needs a release build that already holds this notice, and a newer update published on its channel. Open the app online, stay on the library until the notice appears, and tap Reiniciar. Settings must then show the new OTA identifier, with the same photos in the library. Repeat with the editor open: the notice must wait until you return to the library.
