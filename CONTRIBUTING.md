# Contributing to Granea

## Setup

Install Node.js 24, pnpm 12, and Bun 1.5.0. If you use mise, run `mise install` in the repository root.

```sh
pnpm install --frozen-lockfile
git config core.hooksPath .githooks
pnpm android
```

On macOS with Xcode, use `pnpm ios` to build the iOS app.

## Before opening a pull request

- Read [AGENTS.md](AGENTS.md) and any architecture decisions for the area you touch.
- Run `pnpm run check` from the repository root.
- For UI or rendering changes, include a recording from a release build on a real device.
- Use a conventional title such as `fix(mobile): preserve edits when reopening a photo`.

## Reporting bugs

Include the device model, operating system, app version, and steps to reproduce the issue. If a photo is required to reproduce the bug, attach a sample you can share publicly.

Report vulnerabilities using the process in [SECURITY.md](SECURITY.md).

### Sharing a Linux machine between worktrees

When several agents use the same account, run `bash scripts/shared-host.sh check`
from the repository root to queue the normal checks behind other participating
jobs. For a local Android release APK, generate the native project first, then
run `bash scripts/shared-host.sh arm64-v8a` for a compatible phone or substitute
the emulator ABI (for example `x86_64`). This builds one ABI with two Gradle
workers, two compile slots per Ninja graph and one link slot per graph.
Use the regular release workflow for distribution and multi-ABI verification.

Requires util-linux `flock` and a shared local cache directory. Only commands
started through this script share the lock. The lock is released on exit,
including failure. Ordinary checks, other projects and CI remain independent.
