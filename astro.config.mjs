// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { offline } from './src/offline/build.mjs';

// The public address, for canonical links and the sitemap. Without it both are left out. Vercel tells it by itself.
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = process.env.SITE_URL ?? (vercel && `https://${vercel}`);

export default defineConfig({
  site,
  output: 'static',
  server: { port: 4331 },
  devToolbar: { enabled: false },
  // No page shows code, and the highlighter's inline styles would break the rules below.
  markdown: { syntaxHighlight: false },
  integrations: [react(), ...(site ? [sitemap({ filter: (page) => !/\/(studio|tracks)\/$/.test(page) })] : []), offline()],
  security: {
    // Nothing may be loaded from, or sent to, any other address. Scripts and styles are allowed by hash.
    // `frame-ancestors` cannot be set in a page, so it is in public/_headers and vercel.json.
    csp: {
      directives: [
        "default-src 'self'", "img-src 'self' data: blob:", "font-src 'self'", "connect-src 'self'", "worker-src 'self' blob:",
        "object-src 'none'", "base-uri 'none'", "form-action 'none'",
      ],
    },
  },
  vite: {
    worker: { format: 'es' },
    // Small files stay files. Packed into the styles as data: addresses, the rules above would refuse them.
    build: { assetsInlineLimit: 0 },
  },
});
