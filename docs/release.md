# Mobile release

Granea uses `cc.evuo.granea` on Android and iOS. Run Expo Application Services (EAS) commands from `apps/mobile`. CI installs dependencies with pnpm from the repository root.

## Expo setup

1. Sign in to the account that owns Granea and run `eas init --account <expo-owner> --non-interactive`.
2. Commit the Expo project ID and owner written to `apps/mobile/app.json`.
3. Run the first `eas build --profile production --platform android` interactively to set up the Granea upload key. Run the equivalent command with `--platform ios` to register the bundle ID and select the Apple team and signing credentials.
4. Set the repository's `EXPO_TOKEN` Actions secret to a token authorized for the Granea Expo project.

The production profile builds a signed Android App Bundle and an App Store distribution build. EAS increments Android version codes and iOS build numbers independently of the app's marketing version.

## Over-the-air updates

A push to main touching the mobile app, dependencies or release configuration dispatches the mobile workflow for both platforms. The manual dispatch keeps the existing Google OIDC trust policy. Each run checks the native Expo fingerprints against tags named `mobile-<platform>-build/<hash>` created after the selected uploads succeed. These tags indicate delivery to Play internal or TestFlight. Public rollout still requires store review.

- `auto` publishes a production update when every selected runtime has a matching tag. A missing tag builds the selected platforms on GitHub runners.
- `build` forces a store build. Choose this for the first update-enabled release. Previously installed binaries cannot receive OTAs.
- `update` requires compatible binaries and fails on a missing tag. Invalid fingerprint sources fail in every mode.

Keep the production channel mapped to the production branch in EAS. The embedded bundle starts without waiting for a network response. Compatible downloads take effect on a later launch. To recover from a bad update, revert the JS change and publish again for the same runtime.

### Privacy checks before enabling releases

This supersedes the permission assumption in ADR 0002. Android runs MediaPipe 1.5.0 in a non-exported isolated service. The service receives a read-only preview descriptor and refuses to initialize the detector outside an isolated process. Confirm the service UID lacks Internet access. Keep the Java transport exclusion. The pinned Expo Updates patch removes the installation ID, crash text and failed update history from both downloaders. The request still includes compatibility and update identifiers. Network access is an app-wide capability, so review dependencies and verify release traffic on both platforms. Test offline startup, portrait editing, a compatible update, and rejection of an incompatible runtime on internal builds before production rollout. Review the store disclosures.

## Google Play

1. Create **Granea** as a free app in **Coding Labs Dev** using the existing Google Play developer account. Select English (United States) as the listing language, the **Photography** category, and `cc.evuo.granea` as the Android package name.
2. Upload the first signed AAB manually in Play Console. Use internal testing to verify import, editing, export and sharing on Android before promoting a build. Play may require closed testing and production access, depending on the developer account.
3. Complete the Main store listing and App content forms, including Data safety, ads, app access, target audience and content rating. Use the [listing copy](../apps/mobile/store/listing.md) and [privacy policy](../apps/mobile/store/privacy.md) as source material. Add device screenshots and a feature graphic for the release build.
4. **Submit mobile build** downloads the signed AAB from the selected GitHub Actions run and uploads it to internal testing. Promote the tested release in Play Console when ready.
5. Android submission exchanges GitHub OIDC for a short-lived Android Publisher token. Enable IAM Service Account Credentials and Security Token Service in `granea-play`. The `github-actions/github` provider maps `google.subject` to `assertion.repository_id`. Restrict it to manual releases from `nexckycort/granea` (ID `1503842843`) on main through `store-submit.yml`. Grant that subject Workload Identity User on the Granea Play service account. Both caller and submit job need `id-token: write`.

[Google Play app setup](https://support.google.com/googleplay/android-developer/answer/9859152) · [Expo Submit for Android](https://docs.expo.dev/submit/android/)

## App Store

1. Create an iOS app record in the approved Apple team with bundle ID `cc.evuo.granea`, primary language English (U.S.), and SKU `granea-ios`.
2. Store the App Store Connect private key in the ASC_API_KEY_P8 Actions secret. Keep its key and issuer IDs in sync with the upload step.
3. Upload a signed iOS build with **Submit mobile build** and verify it in TestFlight. Test iPad as well as iPhone because the app declares iPad support.
4. Add the listing, screenshots, support URL, privacy policy URL, age rating and App Privacy answers in App Store Connect. Select the tested build and submit it for App Review.

[App Store Connect app setup](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app) · [Expo Submit for iOS](https://docs.expo.dev/submit/ios/)

## GitHub Actions

Run **Mobile release build** in `build` mode from `main` for Android, iOS or both. GitHub runs `eas build --local` on Ubuntu and macOS in parallel. Expo manages signing credentials and build numbers. The workflow verifies native modules before compilation and checks each signed binary before retaining it for 14 days.

Once all selected builds pass, GitHub sends the AAB to Google Play internal testing and the IPA to TestFlight directly. Public release and review are separate store actions.

If an upload fails, check the destination for the build number before retrying. Run **Submit mobile build** on `main` with the platform and the numeric GitHub Actions run ID of the original release. The retry downloads the verified artifact without rebuilding it.
