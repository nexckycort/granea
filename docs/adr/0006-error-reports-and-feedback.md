# ADR 6: Error reports and feedback through Nexo

Date: 2026-12-24

## Context

Failures on other people's phones were invisible, and there was no way to ask for a feature from the app. Release builds had no `INTERNET` permission. That permission was also the only thing that stopped the usage reporter inside MediaPipe's native library ([ADR 2](0002-on-device-face-landmarks-for-makeup.md)).

## Decision

- **Nexo, as in Trimo.** `src/diagnostics/nexo.ts` creates the client. It captures unhandled JavaScript errors and rejections. `NexoErrorBoundary` sits below the library providers, so a screen that fails to render cannot interrupt a pending save. Handled failures go through `reportError(area, error)`, which has no native imports and can be used from pure modules.
- **Less data than the SDK sends by default.** Nexo uses a random installation identifier and release metadata to measure adoption. There is no periodic request. File locations are removed from errors and from the metadata of feedback. The text a person writes is sent as written.
- **A choice.** Reports are on by default and can be turned off in Settings. When the saved choice cannot be read, nothing is sent.
- **Restricted hosts on Android.** `plugins/with-release-network.cjs` adds a network security configuration to release builds that trusts no certificate except for `nexo.evuo.cc` and the update endpoints `u.expo.dev` and `assets.eascdn.net`, and forbids cleartext. MediaPipe's reporter uses `HttpURLConnection`, which follows it, so its connections fail before a request is sent. `scripts/release/check-android-artifact.ts` checks the configuration on the built app.
- **The key is not in the repository.** The release workflow adds it from the `NEXO_KEY` variable. Without it the client is off and Settings hides the help section.

## Consequences

- The app is no longer provably offline from its permissions. A native library that opens its own sockets would not follow the network security configuration. The artifact check looks for the known uploaders only.
- A blocked connection still resolves the host name and starts a TLS handshake, so Google could see the IP address of a phone if MediaPipe tries to report.
- Native crashes are not captured. They appear in Play Console and App Store Connect.
- The store privacy forms and the privacy policy must describe error reports and feedback.
- `granea-diagnostics/` holds pending reports and the choice. It is left out of backups on purpose.
