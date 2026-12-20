# AGENTS.md

Granea is a local photo editor for iOS and Android. Editing should stay responsive on low- and mid-range phones. Judge performance on a release build running on a representative device.

## Architecture

| Path | Responsibility |
| --- | --- |
| `apps/mobile` | Expo and React Native app |
| `apps/mobile/src/model.ts` | Pure edit model, adjustments, looks, recipes, and history |
| `apps/mobile/src/shader.ts` | SkSL source and uniforms shared by preview and export |
| `apps/mobile/src/engine.tsx` | Skia preview and offscreen export |
| `apps/mobile/src/storage.ts` | Local photo files, previews, and library metadata |
| `apps/mobile/src/ui.tsx` and `apps/mobile/src/theme.ts` | Shared controls, typography, colors, and styling |
| `packages/*` | Workspace libraries when shared code is needed |
| `docs/adr` | Architecture decisions |

Use pnpm from the repository root to install dependencies and run workspace scripts. Bun stays the runtime for the mobile test suite. Keep native Expo configuration in the mobile workspace.

### Editing and rendering

- Keep the edit model independent of React Native. Preserve source images and store adjustments separately.
- Use bounded previews while editing. Render exports from the original photo at the requested output size.
- Keep image decoding and pixel processing in native-backed APIs. Reuse allocations on frequently updated rendering paths.
- Keep preview and export on the shared shader. Test changes to geometry, parameters, and color math.
- Preserve photos and saved edits when changing the storage layout. Validate unknown persisted values at the storage boundary.

### Mobile views

Review mobile view changes against [vercel-composition-patterns](.agents/skills/vercel-composition-patterns/SKILL.md) and [vercel-react-native-skills](.agents/skills/vercel-react-native-skills/SKILL.md). Fix issues found and summarize them in the final report.
Use the existing theme, icon system, and reusable controls. Apply the [React Native performance skill](.agents/skills/react-native-best-practices/SKILL.md) when tuning performance.

## Testing

Run `pnpm run check` from the root. It runs workspace type checks and unit tests, including the CanvasKit shader tests in `apps/mobile/tests`.
Use Argent on a supported device to investigate UI and performance issues. Follow the relevant [Argent skill](.agents/skills/) for the task.

## File size limit

The pre-commit hook rejects staged source files over 20 KB. Split growing files by responsibility. Generated files marked in `.gitattributes`, GitHub workflows, and UI kit components are exempt.

## Commits and pull requests

Use conventional titles of the form `type(scope): summary`. Valid types are `feat`, `fix`, `docs`, `chore`, `refactor`, and `test`.
Prefer a single focused PR. If the change requires a stack, use GitHub stacks and keep each PR independently testable.

## Style guide

- Follow neighboring code and use established types and helpers.
- Keep validation at the boundary and pass typed values inward.
- Prefer type inference, early returns, `const`, and simple control flow. Avoid `any`.
- Import workspace packages by package name. Use named imports and top-level type imports. Reserve namespace imports for third-party libraries documented that way.
- Defer loading heavy modules until needed.
- Extract helpers when their names clarify a complex step or when they are reusable.
- Keep comments for platform constraints, compatibility quirks, and other reasons the code cannot express.
