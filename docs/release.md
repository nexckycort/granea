# Mobile release

Granea uses `cc.evuo.granea` on Android and iOS. Run Expo Application Services (EAS) commands from `apps/mobile`. CI installs from the root Bun lockfile.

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
4. For later uploads, add a Granea-scoped Google Play service account in EAS credentials. The **Submit mobile build** workflow uploads the selected EAS build to internal testing. Promote the tested release in Play Console when it is ready for review and rollout.

[Google Play app setup](https://support.google.com/googleplay/android-developer/answer/9859152) · [Expo Submit for Android](https://docs.expo.dev/submit/android/)

## App Store

1. Create an iOS app record in the approved Apple team with bundle ID `cc.evuo.granea`, primary language English (U.S.), and SKU `granea-ios`.
2. Set `ASC_APP_ID` in Actions repository variables to the app's numeric Apple ID. Configure an App Store Connect API key for Granea in EAS credentials.
3. Upload a signed iOS build with **Submit mobile build** and verify it in TestFlight. Test iPad as well as iPhone because the app declares iPad support.
4. Add the listing, screenshots, support URL, privacy policy URL, age rating and App Privacy answers in App Store Connect. Select the tested build and submit it for App Review.

[App Store Connect app setup](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app) · [Expo Submit for iOS](https://docs.expo.dev/submit/ios/)

## GitHub Actions

Run **Mobile release build** from `main` and select one or both platforms. Copy the EAS build ID for the platform you want to deliver. Run **Submit mobile build** from `main` with that exact ID and the matching platform. Google Play and App Store Connect manage store review and public release.
