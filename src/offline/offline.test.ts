import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { filesToStore } from './build.mjs';

it('keeps pages, scripts, styles, fonts and drawings, and leaves out downloads and large pictures', () => {
  const kept = [
    '404.html', '_astro/Studio.B91.js', '_astro/archivo.woff2', '_astro/page.css', 'favicon.svg', 'images/apple-touch-icon.png', 'images/icon-192.png', 'index.html',
    'manifest.webmanifest', 'pictures/valley-run.svg', 'studio/index.html', 'theme.js',
  ];
  const left = ['_astro/studio-dark.avif', '_astro/studio-dark.webp', '_headers', 'favicon.ico', 'files/valley-run-a4.pdf', 'images/og-default.png', 'robots.txt', 'sitemap-0.xml', 'sw.js'];
  expect(filesToStore([...left, ...kept].reverse())).toEqual(kept);
});

it('the build can fill in the worker', () => {
  const worker = readFileSync('src/offline/worker.js', 'utf8');
  expect(worker.match(/__VERSION__/g)).toHaveLength(1);
  expect(worker.match(/__FILES__/g)).toHaveLength(1);
});
