# Granea

Granea is a local, non-destructive photo editor for iOS and Android. It includes film-inspired looks, color and tone adjustments, curves, masks, and JPEG and PNG export.

## Development

Install Node.js 24 and Bun 1.5.0. The repository uses a single Bun lockfile for its workspaces.

```sh
bun install --frozen-lockfile
bun run start
```

Use `bun run android` with Android Studio or `bun run ios` on macOS with Xcode to build and launch the native app.

```sh
bun run check
```

The [mobile workspace](apps/mobile/README.md) documents the editor and its rendering pipeline. See [CONTRIBUTING.md](CONTRIBUTING.md) for repository conventions.

The [mobile release guide](docs/release.md) covers Expo builds, Google Play, and the App Store.
