import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// The canonical URL is updated to the Cloudflare Pages production URL.
// When a custom domain is connected, change `site` in one place.
export default defineConfig({
  site: 'https://miss-afro-austria.pages.dev',
  integrations: [
    sitemap({
      filter: (page) =>
        !page.includes('/thank-you/') &&
        !page.includes('/portal/') &&
        !page.includes('/admin/'),
    }),
  ],
  build: {
    format: 'directory',
  },
});
