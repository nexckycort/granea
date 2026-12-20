import sitemap from '@astrojs/sitemap'
import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://granea.evuo.cc',
  integrations: [sitemap()],
  build: { inlineStylesheets: 'always' },
})
