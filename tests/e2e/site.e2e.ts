/** The site as a whole: its links, its home page, and that nothing gets out of it or into it. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'puppeteer-core';
import { describe, expect, it } from 'vitest';
import { FIREFOX, PAGES, ROOT, expectProblems, follow, pause, site, textOf, visit } from './browser';
import { serve } from './serve';

const STUDIO = '/studio/?template=valley-run';

it('every link leads somewhere, also to the right place on the page', async () => {
  const wrong: string[] = [];
  const known = new Map<string, string>();
  const read = async (path: string) => known.get(path) ?? known.set(path, await fetch(site.address + path).then((r) => (r.ok ? r.text() : ''))).get(path)!;
  let count = 0;
  for (const from of PAGES) {
    const html = readFileSync(join(ROOT, from, 'index.html'), 'utf8');
    for (const [, href] of html.matchAll(/<(?:a|link)\b[^>]*?\shref="([^"]+)"/g)) {
      const to = new URL(href.replaceAll('&amp;', '&'), site.address + from);
      if (to.origin !== site.address || href.startsWith('http')) continue;
      count++;
      const target = await read(to.pathname);
      if (target === '' || (to.hash.length > 1 && !target.includes(`id="${to.hash.slice(1)}"`))) wrong.push(`${href} on ${from}`);
    }
  }
  expect(count).toBeGreaterThan(200);
  expect(wrong).toEqual([]);
});

it('an address that does not exist says so, and shows the way back', async () => {
  const page = await visit('/not/here');
  expect(await textOf(page, 'main')).toMatch(/The line ends here/);
  expectProblems(page, /404/);
  await follow(page, 'main a[href="/"]');
  expect(new URL(page.url()).pathname).toBe('/');
});

describe('the home page', () => {
  /** How many different places the robot is seen at after the page was scrolled. */
  const places = async (page: Page): Promise<number> => {
    await page.waitForSelector('.home-line .robot');
    await page.evaluate(() => scrollTo(0, 900));
    const seen = new Set<string | null>();
    for (let i = 0; i < 10; i++) {
      seen.add(await page.$eval('.home-line .robot', (r) => r.getAttribute('transform')));
      await pause(40);
    }
    return seen.size;
  };
  it('moves a robot along the line', async () => {
    expect(await places(await visit('/'))).toBeGreaterThan(4);
  });

  it.skipIf(FIREFOX)('stands still for people who asked for less motion', async () => {
    const calm = await visit('/', { calm: true });
    expect(await places(calm)).toBeLessThan(3);
    expect(await calm.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
  });

  it('opens its own line as a track in the studio', async () => {
    const page = await visit('/');
    await page.waitForSelector('.home-line .robot');
    await follow(page, 'a[href*="#track="]');
    await page.waitForSelector('.board-edge');
    await page.waitForFunction(() => /\d/.test(document.querySelector('.status-facts')?.textContent ?? ''));
    expect(await textOf(page, '.status-facts')).toMatch(/^(Route|Lap) \d/);
  });
});

it('nothing can leave a page, and nothing foreign can run on it', async () => {
  const elsewhere = await serve(ROOT);
  const page = await visit(STUDIO);
  await page.waitForSelector('.board-edge');
  const stopped = await page.evaluate(async (other) => {
    const rules = new Set<string>();
    addEventListener('securitypolicyviolation', (e) => rules.add(e.effectiveDirective));
    const put = (name: string, set: (e: any) => void) => { const e = document.createElement(name); set(e); document.body.append(e); return e as any; };
    // Chrome refuses in silence, and Firefox some of it with an exception.
    const attempt = (act: () => unknown) => { try { act(); } catch { /* Refused. */ } };
    await fetch(`${other}/fetch`).catch(() => undefined);
    navigator.sendBeacon(`${other}/beacon`, 'x');
    attempt(() => new WebSocket(`${other.replace('http', 'ws')}/socket`));
    put('img', (e) => { e.src = `${other}/image`; });
    put('script', (e) => { e.src = `${other}/script`; });
    put('script', (e) => { e.textContent = 'window.ran = true'; });
    put('div', (e) => { e.innerHTML = '<img src="x:" onerror="window.ran = true">'; });
    put('link', (e) => { e.rel = 'stylesheet'; e.href = `${other}/style`; });
    put('iframe', (e) => { e.src = `${other}/frame`; });
    attempt(() => put('form', (e) => { e.action = `${other}/form`; e.method = 'post'; }).submit());
    await new Promise((done) => setTimeout(done, 500));
    return { rules: [...rules].sort(), ran: 'ran' in window };
  }, elsewhere.address);
  expect(stopped).toEqual({
    rules: ['connect-src', 'form-action', 'frame-src', 'img-src', 'script-src-attr', 'script-src-elem', 'style-src-elem'], ran: false,
  });
  expect(elsewhere.asked).toEqual([]);
  expectProblems(page, /Content.Security.Policy|asked another server|net::ERR|violates|Refused/);
  await elsewhere.stop();
});

it('no other site can show a page inside its own', async () => {
  const other = await serve(ROOT);
  other.change = (path, content) => (path === '/terms/' ? `<!doctype html><title>Trap</title><iframe src="${site.address}${STUDIO}"></iframe>` : content);
  const page = await visit('/');
  await page.goto(`${other.address}/terms/`, { waitUntil: 'load' });
  await pause(300);
  expect(await Promise.all(page.frames().slice(1).map((f) => f.$('.board-edge').catch(() => null)))).toEqual([null]);
  expectProblems(page, /frame-ancestors|asked another server/);
  await other.stop();
});
