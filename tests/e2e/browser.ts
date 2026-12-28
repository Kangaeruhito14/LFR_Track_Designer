/**
 * A real browser and the built site, for every file of tests. Each page is opened as if somebody came for the
 * first time. A test fails when one of its pages writes an error, gets a failed answer, or asks another server
 * for anything at all.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import puppeteer, { type Browser, type Page, Puppeteer } from 'puppeteer-core';
import { afterAll, afterEach, beforeAll, expect } from 'vitest';
import { parseDocument } from '@/core/document/parse';
import type { TrackDocument } from '@/core/document/types';
import { type Site, serve } from './serve';

export const ROOT = resolve(process.env.SITE_DIR ?? 'dist');
if (!existsSync(join(ROOT, 'index.html'))) throw new Error(`There is no built site in ${ROOT}. Run “npm run build” first.`);
/** The address of every page. */
export const PAGES = readdirSync(ROOT, { recursive: true, encoding: 'utf8' }).filter((f) => basename(f) === 'index.html').map((f) => `/${f.replaceAll('\\', '/').slice(0, -'index.html'.length)}`).sort();
/** BROWSER=firefox runs the tests in Firefox instead of Chrome. What it cannot be told to do is skipped there. */
export const FIREFOX = process.env.BROWSER === 'firefox';
/** SLOW=6 makes every page in Chrome six times slower. It finds the tests that do not wait for what they need. */
const SLOW = Number(process.env.SLOW ?? 1);
export let site: Site;
let browser: Browser;

interface Seen { readonly page: Page; readonly problems: string[]; readonly folder: string }
const seen: Seen[] = [];
const of = (page: Page): Seen => seen.find((s) => s.page === page)!;

/** The first start on a fresh build machine is slow: Firefox took 13 to 19 seconds there, and once more than 30. */
const START_MS = 90_000;

/** Without a window, Chrome believes that it has no mouse, and hides scroll bars. People at a desk have both. */
const DESK = [
  '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4',
  // Without a sandbox only on build machines, where Chrome often may not create one.
  ...(process.env.CI ? ['--no-sandbox'] : []),
];

beforeAll(async () => {
  site = await serve(ROOT);
  const path = process.env.BROWSER_PATH;
  browser = await puppeteer.launch(FIREFOX ? { browser: 'firefox', executablePath: path ?? '/usr/bin/firefox', timeout: START_MS }
    : { ...(path ? { executablePath: path } : { channel: 'chrome' as const }), timeout: START_MS, ignoreDefaultArgs: ['--hide-scrollbars'], args: DESK });
}, START_MS + 10_000);

afterAll(async () => {
  await browser?.close();
  await site?.stop();
});

afterEach(async ({ task }) => {
  const all = seen.splice(0);
  if (task.result?.state === 'fail') {
    const folder = join(tmpdir(), 'trackforge-e2e');
    mkdirSync(folder, { recursive: true });
    for (const [i, s] of all.entries()) {
      const picture = join(folder, `${task.name.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}-${i + 1}.png`);
      await s.page.screenshot({ path: picture }).then(() => console.error(`Picture of the page: ${picture}`), () => undefined);
    }
  }
  await Promise.all([...new Set(all.map((s) => s.page.browserContext()))].map((c) => c.close()));
  await site.reset();
  expect(all.flatMap((s) => s.problems)).toEqual([]);
});

function watch(page: Page, folder: string): void {
  const problems: string[] = [];
  seen.push({ page, problems, folder });
  const add = (kind: string, text: string) => {
    // Firefox complains when a page is left before its icon has come.
    if (!(FIREFOX && /(favicon|apple-touch-icon)\.\w+’/.test(text))) problems.push(`${kind}: ${text}`);
  };
  page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) add(m.type(), m.text()); });
  page.on('pageerror', (e) => add('error', e instanceof Error ? e.message : String(e)));
  page.on('request', (r) => { if (!r.url().startsWith(site.address) && !/^(data|blob|about):/.test(r.url())) problems.push(`asked another server: ${r.url()}`); });
}

export interface Visitor {
  readonly width?: number;
  readonly height?: number;
  readonly touch?: boolean;
  readonly dark?: boolean;
  /** Asks for less motion. */
  readonly calm?: boolean;
  /** False for a browser with JavaScript switched off. */
  readonly script?: boolean;
  /** Opens a second tab of the same browser instead of a new visitor. */
  readonly beside?: Page;
}

export const PHONE = { width: 390, height: 844, touch: true } as const;

export async function visit(path: string, { width = 1366, height = 850, touch = false, dark = false, calm = false, script = true, beside }: Visitor = {}): Promise<Page> {
  if (FIREFOX && (dark || calm || !script)) throw new Error('Firefox cannot be told this. Skip the test there.');
  // The files stay in the folder for temporary files, which the system empties by itself.
  const folder = beside ? of(beside).folder : mkdtempSync(join(tmpdir(), 'trackforge-'));
  const context = beside?.browserContext() ?? await browser.createBrowserContext({ downloadBehavior: { policy: 'allow', downloadPath: folder } });
  const page = await context.newPage();
  watch(page, folder);
  await page.setViewport({ width, height, hasTouch: touch, isMobile: touch });
  if (!FIREFOX) await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }]);
  if (!script) await page.setJavaScriptEnabled(false);
  if (SLOW > 1) await page.emulateCPUThrottling(SLOW);
  await page.goto(site.address + path, { waitUntil: 'load' });
  return page;
}

/** For tests that cause trouble on purpose: every message so far has to fit, and is then forgotten. */
export function expectProblems(page: Page, fits: RegExp): void {
  for (const problem of of(page).problems.splice(0)) expect(problem).toMatch(fits);
}

export const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Lets the page draw twice, so that it has answered what was done before. */
export const drawn = (page: Page): Promise<void> => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

// Firefox needs so long to list the names on a page that a moving one gets ahead of it, so there the names are read here.
if (FIREFOX) Puppeteer.registerCustomQueryHandler('called', {
  queryAll: (_root, query) => {
    // Nothing behind an open window can be reached.
    const root = [...document.querySelectorAll('dialog:modal')].at(-1) ?? document;
    const [, role, name] = /^(\w+) (.*)$/.exec(query)!;
    const kinds: Record<string, string> = { button: 'button:not([role])', textbox: 'input, textarea', combobox: 'select', checkbox: 'input[type=checkbox]' };
    const words = (e: HTMLElement) => e.getAttribute('aria-label') ?? (e as HTMLInputElement).labels?.[0]?.innerText ?? e.innerText;
    return [...root.querySelectorAll<HTMLElement>(kinds[role] ?? `[role=${role}]`)].filter((e) => e.checkVisibility() && words(e).trim().replace(/\s+/g, ' ') === name);
  },
});

/** Finds things as a screen reader does, by what they are and what they are called. */
export const by = (role: string, name: string): string => (FIREFOX ? `::-p-called(${role} ${name})` : `::-p-aria([name="${name}"][role="${role}"])`);

/** Something on the page, moved out from under anything that stays in place while the page scrolls. */
const reach = (page: Page, selector: string) =>
  page.locator(selector).setTimeout(8000).map((e) => { (e as Element).scrollIntoView({ block: 'nearest', behavior: 'instant' }); return e as Element; });

export async function click(page: Page, selector: string): Promise<void> {
  await reach(page, selector).click();
  await drawn(page);
}

export const press = (page: Page, name: string, role = 'button'): Promise<void> => click(page, by(role, name));

/** Clicks a link, and waits for the page behind it. */
export async function follow(page: Page, selector: string): Promise<void> {
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), reach(page, selector).click()]);
}

/** Types into a field and presses Enter. */
export async function fill(page: Page, label: string, value: string): Promise<void> {
  await page.locator(by('textbox', label)).setTimeout(8000).click({ count: 3 });
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
  await drawn(page);
}

/** Clicks an entry of the menu that is open. */
export const choose = (page: Page, label: string): Promise<void> => click(page, `::-p-xpath(//*[@role="menu"]//button[.//span[@class="menu-label"][text()="${label}"]])`);

/** Picks up a part in the library, ready to be put on the board. */
export const pick = (page: Page, part: string): Promise<void> => click(page, `::-p-xpath(//button[contains(@class, "tile")][span[text()="${part}"]])`);

/** Keys together, such as "Control+Shift+z". */
export async function keys(page: Page, combination: string): Promise<void> {
  const parts = combination.split('+') as Parameters<Page['keyboard']['press']>[0][];
  const last = parts.pop()!;
  for (const k of parts) await page.keyboard.down(k);
  await page.keyboard.press(last);
  for (const k of parts.reverse()) await page.keyboard.up(k);
  await drawn(page);
}

/** Waits until the studio shows the track that was asked for. Before that it does not listen to keys. */
export async function opened(page: Page): Promise<void> {
  await page.waitForSelector('.studio[data-phase=ready] .board-edge');
}

export const textOf = (page: Page, selector: string): Promise<string> => page.$eval(selector, (e) => (e as HTMLElement).innerText.trim());

/** Waits until something on the page says this. */
export const says = async (page: Page, selector: string, words: RegExp): Promise<void> => {
  await page.waitForFunction((s, w) => [...document.querySelectorAll<HTMLElement>(s)].some((e) => new RegExp(w).test(e.innerText)), { timeout: 10_000 }, selector, words.source)
    .catch(async () => expect(await page.$$eval(selector, (all) => all.map((e) => (e as HTMLElement).innerText))).toContainEqual(expect.stringMatching(words)));
};

/** What the browser has stored of the open track, once the studio says that it is saved. */
export async function saved(page: Page): Promise<TrackDocument> {
  await drawn(page);
  await says(page, '.save-state', /^Saved on this device$/);
  const stored = await page.evaluate(() => new Promise<unknown>((resolve, reject) => {
    const opening = indexedDB.open('trackforge');
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const get = opening.result.transaction('documents').objectStore('documents').get(new URLSearchParams(location.search).get('id')!);
      get.onsuccess = () => { opening.result.close(); resolve(get.result?.doc); };
    };
  }));
  const parsed = parseDocument(stored);
  if (!parsed.ok) throw new Error(parsed.error);
  expect(parsed.warnings).toEqual([]);
  return parsed.doc;
}

/** The studio with a board, whose places are given in millimetres. */
export interface Board {
  at(x: number, y: number): [number, number];
  click(x: number, y: number): Promise<void>;
  drag(from: readonly [number, number], to: readonly [number, number]): Promise<void>;
}

export async function boardOf(page: Page, widthMm: number): Promise<Board> {
  await opened(page);
  await drawn(page);
  // The board itself, and not its edge: browsers do not agree whether the size of a shape includes its outline.
  const r = await page.$eval('.board-edge + rect', (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width }; });
  const at = (x: number, y: number): [number, number] => [r.x + (x * r.w) / widthMm, r.y + (y * r.w) / widthMm];
  return {
    at,
    async click(x, y) {
      await page.mouse.move(...at(x, y), { steps: 4 });
      await page.mouse.click(...at(x, y));
      await drawn(page);
    },
    async drag(from, to) {
      await page.mouse.move(...at(...from), { steps: 3 });
      await page.mouse.down();
      await page.mouse.move(...at(...to), { steps: 8 });
      await drawn(page);
      await page.mouse.up();
      await drawn(page);
    },
  };
}

/** Opens a new empty board from the start window. */
export async function emptyBoard(page: Page, widthMm = 2400, heightMm = 1200): Promise<Board> {
  await page.waitForSelector('.board-choice');
  await fill(page, 'Width', String(widthMm));
  await fill(page, 'Height', String(heightMm));
  await press(page, 'Start with this size');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  return boardOf(page, widthMm);
}

export interface Download { readonly name: string; readonly path: string; readonly data: Buffer }

/** The file that appears when `act` is done. A file with the same name as before counts as new. */
export async function download(page: Page, act: () => Promise<unknown>): Promise<Download> {
  const { folder } = of(page);
  const files = () => new Map(readdirSync(folder).filter((f) => !/\.(crdownload|part)$/.test(f)).map((f) => [f, statSync(join(folder, f), { throwIfNoEntry: false })?.mtimeMs ?? 0]));
  const before = files();
  await act();
  // The largest picture needs a few seconds, and more in a slower browser.
  const end = Date.now() + 36_000 * SLOW;
  while (Date.now() < end) {
    const found = [...files()].find(([name, time]) => before.get(name) !== time);
    if (found) {
      const path = join(folder, found[0]);
      const data = readFileSync(path);
      await pause(60);
      if (statSync(path).size === data.length && data.length > 0) {
        // Firefox opens every new PDF in a tab in front of the page.
        if (FIREFOX && path.endsWith('.pdf')) {
          await page.waitForFunction(() => document.hidden, { polling: 50, timeout: 3000 }).catch(() => undefined);
          await page.bringToFront();
        }
        return { name: found[0], path, data };
      }
    }
    await pause(60);
  }
  throw new Error('No file came.');
}

/** Gives files to the window that `act` opens for choosing them. */
export async function chooseFile(page: Page, act: () => Promise<unknown>, ...paths: string[]): Promise<void> {
  // The browser has to know that somebody waits for the window before it opens. Otherwise it shows its own.
  const [chooser] = await Promise.all([page.waitForFileChooser({ timeout: 8000 }), drawn(page).then(act)]);
  await chooser.accept(paths);
  await drawn(page);
}
