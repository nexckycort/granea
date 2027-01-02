# Mobile release

Granea uses `cc.evuo.granea` on Android and iOS. Run Expo Application Services (EAS) commands from `apps/mobile`. CI installs dependencies with pnpm from the repository root.

## Expo setup

1. Sign in to the account that owns Granea and run `eas init --account <expo-owner> --non-interactive`.
2. Commit the Expo project ID and owner written to `apps/mobile/app.json`.
3. Run the first `eas build --profile production --platform android` interactively to set up the Granea upload key. Run the equivalent command with `--platform ios` to register the bundle ID and select the Apple team and signing credentials.
4. Set the repository's `EXPO_TOKEN` Actions secret to a token authorized for the Granea Expo project.

The production profile builds a signed Android App Bundle and an App Store distribution build. EAS increments Android version codes and iOS build numbers independently of the app's marketing version.

## Google Play

1. Create **Granea** as a free app in **Coding Labs Dev** using the existing Google Play developer account. Select English (United States) as the listing language, the **Photography** category, and `cc.evuo.granea` as the Android package name.
2. Upload the first signed AAB manually in Play Console. Use internal testing to verify import, editing, export and sharing on Android before promoting a build. Play may require closed testing and production access, depending on the developer account.
3. Complete the Main store listing and App content forms, including Data safety, ads, app access, target audience and content rating. Use the [listing copy](../apps/mobile/store/listing.md) and [privacy policy](../apps/mobile/store/privacy.md) as source material. Add device screenshots and a feature graphic for the release build.
4. **Submit mobile build** downloads the signed AAB from the selected GitHub Actions run and uploads it to internal testing. Promote the tested release in Play Console when ready.
5. Android submission exchanges GitHub OIDC for a short-lived Android Publisher token. Enable IAM Service Account Credentials and Security Token Service in `granea-play`. The `github-actions/github` provider maps `google.subject` to `assertion.repository_id`. Restrict it to workflow_dispatch releases from `nexckycort/granea` (ID `1503842843`) on main through `store-submit.yml`. Grant that subject Workload Identity User on the Granea Play service account. Both caller and submit job need `id-token: write`.

[Google Play app setup](https://support.google.com/googleplay/android-developer/answer/9859152) · [Expo Submit for Android](https://docs.expo.dev/submit/android/)

## Store names and listings

**Submit mobile build** uploads binaries only. It never changes the name, description or keywords. After editing the [listing copy](../apps/mobile/store/listing.md), change them by hand in both languages:

- Google Play: **Main store listing**. The store name goes in **App name**, separately for each language, along with the short and full descriptions. Send the changes for review.
- App Store: **App Information** holds the name and subtitle for each language. The keywords and description belong to the version page. Apple accepts a new name only with a new app version, so prepare it before submitting that version.

The home screen shows the name from `apps/mobile/app.json`, which stays Granea.

## App Store

1. Create an iOS app record in the approved Apple team with bundle ID `cc.evuo.granea`, primary language English (U.S.), and SKU `granea-ios`.
2. Store the App Store Connect private key in the ASC_API_KEY_P8 Actions secret. Keep its key and issuer IDs in sync with the upload step.
3. Upload a signed iOS build with **Submit mobile build** and verify it in TestFlight. Test iPad as well as iPhone because the app declares iPad support.
4. Add the listing, screenshots, support URL, privacy policy URL, age rating and App Privacy answers in App Store Connect. Select the tested build and submit it for App Review.

[App Store Connect app setup](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app) · [Expo Submit for iOS](https://docs.expo.dev/submit/ios/)

## iOS share extension

Granea appears in the iOS share sheet and in Files as an app that can receive a copy of a photo, through `CFBundleDocumentTypes` in `app.json`. It opens one photo at a time. It has no share extension, which would add Granea to the row of apps in the share sheet of Photos and accept several photos.

The extension is left out because it breaks the release build until it is signed. It is a second target with its own provisioning profile, and `eas build --non-interactive` in CI cannot create one with only `EXPO_TOKEN`. Before adding it, the owner of the Apple team has to do this once:

1. In [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/identifiers/list), register the App Group `group.cc.evuo.granea`.
2. Register the App ID `cc.evuo.granea.share` with the App Groups capability and assign that group to it.
3. Add the App Groups capability to `cc.evuo.granea` and assign the same group. This invalidates its current App Store profile.
4. On a branch with the extension configured, run `eas build --profile production --platform ios` interactively from `apps/mobile` and sign in to Apple. EAS regenerates the App Store profile of the app and creates the one of the extension. Both are stored with the project, and CI uses them from then on.
5. Check both targets with `eas credentials --platform ios`, then run **Mobile release** for iOS.

`expo-sharing` includes a config plugin that generates the extension (`ios.enabled`, `ios.extensionBundleIdentifier`, `ios.appGroupId`, `ios.activationRule`). It also declares the extension to EAS under `extra.eas.build.experimental.ios.appExtensions`. Its receiving API is experimental. On Android it opens `file://` URIs, copies without limits and ignores “Open with”, so Android uses `modules/granea-incoming` instead. Keep `android.enabled` off.

## GitHub Actions

Each mobile push to `main` starts **Mobile release** directly. Only the Play upload uses a separate dispatch for Google OIDC. The release waits for that result before tagging. Decisions run serially and native builds are serialized per platform. Manual runs can select either platform or both and use `auto`, `build` or `update`.

After checks, CI generates a production fingerprint per platform. The first run builds both binaries. A successful submission records a `mobile-<platform>-build/<fingerprint>` tag. If GitHub refuses the tag, a successful deployment in `granea-internal` records the same fingerprint and commit. Auto mode publishes an EAS Update for each matching platform and builds the others. Forced updates fail without a match. A standalone submission retry does not create a tag, so the next automatic run may rebuild.

The production profile and updates share the `production` channel. **Promoting a binary to the public store also gives compatible public installations access to future main updates.** Older binaries without expo-updates cannot receive them. Check the channel mapping in EAS before promotion. Test by opening a fresh internal build offline, then online and restarting after an OTA download. Confirm a JS-only change keeps the runtime and a native plugin change triggers a build.

Each launch looks for an update in the background without delaying the first screen (`fallbackToCacheTimeout: 0`). Returning to the app looks again, at most every 30 minutes. Once downloaded, `UpdateNotice` offers a restart on the library. Otherwise the update applies on the next launch. See [what was checked](ota-updates-coverage.md).

For native releases, GitHub runs `eas build --local` on Ubuntu and macOS in parallel. Expo manages signing credentials and build numbers. The workflow verifies native modules before compilation and checks each signed binary before retaining it for 14 days.

As each build passes, GitHub sends the AAB to Google Play internal testing and the IPA to TestFlight directly. Public release and review are separate store actions.

If an upload fails, check the destination for the build number before retrying. Run **Submit mobile build** on `main` with the platform and the numeric GitHub Actions run ID of the original release. The retry downloads the verified artifact without rebuilding it.

## 2026 Recap home banner

Set the boolean flag `recap-2026-banner` in Granea’s Nexo environment to `false` to hide the promotion above the camera roll. Set it to `true` to restore it. The SDK reads cached flags, fetches them at startup and refreshes when the app returns to the foreground, unless Nexo already answered in the last 15 minutes. An app that stays alive can therefore show the previous value for up to 15 more minutes, until its next return to the foreground after that. A failed request does not count, so the next return tries again. The banner defaults to visible. The template remains available in Collages.
