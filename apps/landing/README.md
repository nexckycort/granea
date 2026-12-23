# Granea Landing

The website at <https://granea.evuo.cc>: a static Astro site in Spanish with
the home page and the privacy policy (`/privacidad`). It links to the App Store,
Google Play and the GitHub repo. The header button opens the visitor's own store on a phone or
tablet, and scrolls to both links elsewhere.

## Development

Install Node.js 24, pnpm 12, and Bun 1.5.0. Run these from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm --filter @granea/landing dev     # Astro dev server
pnpm --filter @granea/landing build   # static build into dist/
pnpm --filter @granea/landing preview # serve dist/
pnpm --filter @granea/landing typecheck
```

Inside `apps/landing`, the same scripts run with `pnpm run dev`, `pnpm run build`, and so on.

## Layout

- `src/pages`: `index.astro` and `privacidad.astro`.
- `src/components`: the page sections (hero, looks, features, craft, privacy,
  philosophy, community, final CTA) and the shared pieces (navbar, footer,
  wordmark, icons, phone frame).
- `src/layouts/Layout.astro`: the shared head and metadata.
- `src/site.ts`: contact email, GitHub, store and license URLs.
- `public`: favicon, app icon, real app screenshots in `screens/`, and `robots.txt`.

## Deploy

`pnpm --filter @granea/landing deploy` (Wrangler) deploys the static build to Cloudflare Pages.
