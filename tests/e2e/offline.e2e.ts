/** After one visit the whole site works without a connection, and a new version replaces it at a good moment. */
import type { Page } from 'puppeteer-core';
import { expect, it } from 'vitest';
import { PAGES, expectProblems, keys, pause, saved, says, site, textOf, visit } from './browser';

/** A visitor whose browser has finished storing the site. */
const settled = async (): Promise<Page> => {
  const page = await visit('/');
  await page.evaluate(async () => {
    const worker = (await navigator.serviceWorker.ready).active!;
    if (worker.state !== 'activated') await new Promise<void>((done) => worker.addEventListener('statechange', () => { if (worker.state === 'activated') done(); }));
  });
  return page;
};
const go = (page: Page, path: string) => page.goto(site.address + path, { waitUntil: 'load' });

it('works with the server switched off: every page, the studio, and saving', async () => {
  const page = await settled();
  await site.stop();
  for (const path of [...PAGES, '/guide']) {
    await go(page, path);
    await page.waitForFunction(() => document.body.innerText.length > 100, { timeout: 5000 });
    expect(await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].some((f) => f.family.includes('Archivo') && f.status === 'loaded'); }), path).toBe(true);
  }
  await go(page, '/nothing-here/');
  expect(await textOf(page, 'main')).toMatch(/The line ends here/);
  expectProblems(page, /Failed to load|ERR_|Failed to update/);
  await go(page, '/studio/?template=valley-run');
  await says(page, '.chip', /No problems found/);
  await keys(page, 'Control+a');
  await keys(page, 'ArrowRight');
  const before = await saved(page);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.board-edge');
  expect(await saved(page)).toEqual(before);
  expectProblems(page, /Failed to load|ERR_|Failed to update/);
});

it('shows new pages at once, and changes the stored copy when no page is open', async () => {
  const page = await settled();
  site.change = (path, content) => (path === '/sw.js' ? String(content).replace(/VERSION = "[0-9a-f]+"/, 'VERSION = "another"') : path === '/guide/' ? String(content).replace('<h1', '<h1 id="another"') : content);
  await go(page, '/guide/');
  expect(await page.$('#another')).not.toBeNull();
  await page.evaluate(async () => {
    const all = (await navigator.serviceWorker.getRegistration())!;
    await all.update();
    const worker = all.installing;
    if (worker) await new Promise<void>((done) => worker.addEventListener('statechange', () => done(), { once: true }));
  });
  const stores = (from: Page) => from.evaluate(() => caches.keys());
  expect(await stores(page)).toHaveLength(2);
  const later = await page.browserContext().newPage();
  await page.close();
  await pause(600);
  await go(later, '/');
  await later.waitForFunction(async () => (await caches.keys()).length === 1, { timeout: 8000 });
  expect((await stores(later))[0]).toContain('another');
});

it('does not wait for a connection that never answers', async () => {
  const page = await settled();
  site.delay = 20_000;
  const begin = Date.now();
  await go(page, '/terms/');
  expect(Date.now() - begin).toBeLessThan(7000);
  expect(await textOf(page, 'h1')).toMatch(/Terms/);
});
