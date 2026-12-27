// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

// The public address, for canonical links and the sitemap. Without it both are left out.
const site = process.env.SITE_URL;

export default defineConfig({
  site,
  output: 'static',
  server: { port: 4331 },
  devToolbar: { enabled: false },
  // No page shows code, and the highlighter's inline styles would break the rules below.
  markdown: { syntaxHighlight: false },
  integrations: [react(), ...(site ? [sitemap()] : [])],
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
  vite: { worker: { format: 'es' } },
});
