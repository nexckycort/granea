# Contributing to Granea

## Setup

Install Node.js 24 and Bun 1.5.0. If you use mise, run `mise install` in the repository root.

```sh
bun install --frozen-lockfile
git config core.hooksPath .githooks
bun run android
```

On macOS with Xcode, use `bun run ios` to build the iOS app.

## Before opening a pull request

- Read [AGENTS.md](AGENTS.md) and any architecture decisions for the area you touch.
- Run `bun run check` from the repository root.
- For UI or rendering changes, include a recording from a release build on a real device.
- Use a conventional title such as `fix(mobile): preserve edits when reopening a photo`.

## Reporting bugs

Include the device model, operating system, app version, and steps to reproduce the issue. If a photo is required to reproduce the bug, attach a sample you can share publicly.

Report vulnerabilities using the process in [SECURITY.md](SECURITY.md).
