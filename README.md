# Granea

Granea is a local, non-destructive photo editor for iOS and Android. It includes film-inspired looks, color and tone adjustments, curves, masks, and JPEG, HEIF and PNG export.

## Development

Install Node.js 24, pnpm 12, and Bun 1.5.0. The repository uses pnpm workspaces, with a lockfile per project and Bun as the runtime for the mobile tests.

```sh
pnpm install --frozen-lockfile
pnpm start
```

Use `pnpm android` with Android Studio or `pnpm ios` on macOS with Xcode to build and launch the native app.

```sh
pnpm run check
```

The [mobile workspace](apps/mobile/README.md) documents the editor and its rendering pipeline. See [CONTRIBUTING.md](CONTRIBUTING.md) for repository conventions.

The [mobile release guide](docs/release.md) covers Expo builds, Google Play, and the App Store.
