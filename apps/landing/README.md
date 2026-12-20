# Granea Landing

The website at <https://granea.evuo.cc>: a static Astro site in Spanish with
the home page and the privacy policy (`/privacidad`). It links to Google Play and
the GitHub repo.

## Development

```sh
cd apps/landing
bun run dev        # Astro dev server
bun run build      # static build into dist/
bun run preview    # serve dist/
bun run typecheck  # astro check
```

## Layout

- `src/pages`: `index.astro` and `privacidad.astro`.
- `src/components`: the page sections (hero, looks, features, craft, privacy,
  philosophy, community, final CTA) and the shared pieces (navbar, footer,
  wordmark, icons, phone frame).
- `src/layouts/Layout.astro`: the shared head and metadata.
- `src/site.ts`: contact email, GitHub, store and license URLs.
- `public`: favicon, app icon, real app screenshots in `screens/`, and `robots.txt`.

## Deploy

`bun run deploy` (Wrangler) deploys the static build to Cloudflare Pages.
