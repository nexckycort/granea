# Error report coverage

Part of [Regression coverage](regression-coverage.md), which explains how to run the flows.

| Incident | Integration coverage | E2E coverage | Remaining gap |
| --- | --- | --- | --- |
| Failures on other phones were invisible, and there was no way to ask for a feature | diagnostics.test.ts runs the installed Nexo SDK and checks what leaves the phone: areas, removed file names, no identifier, and the limit per failure. androidTelemetry.test.ts checks the network configuration and the artifact check | android-feedback.mjs passed on an Android 37 emulator with a release build. A temporary probe in that build reached Nexo and was refused by play.googleapis.com, another HTTPS host and a cleartext one | iOS, a render failure on a device, and MediaPipe's own reporter against the blocked network |
| Native crashes left no report in Nexo | diagnostics.test.ts runs the installed SDK with a saved crash: file names removed, sent once, and deleted unsent with reports off. report-choice-integration.mjs checks that the saved choice is known before the crash is collected | android-native-crash.mjs passed on an Android 13 emulator with a release build that reported to a local receiver: SIGSEGV and a Java exception arrived on the next start, and with reports off a SIGSEGV was deleted without being sent | Arrival in the development environment of Nexo, a crash on an iPhone, and arm64 phones |
