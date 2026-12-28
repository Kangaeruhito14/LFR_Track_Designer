/**
 * Makes the pictures of the site from the site itself:
 *   studio    src/assets/studio-light.png and studio-dark.png, the studio with a template open
 *   preview   public/images/og-default.png, shown where a link to the site is shared
 *   icon      public/favicon.ico, from public/favicon.svg, for browsers that ask for nothing else
 *
 * Start the dev server first (npm run dev), then: node scripts/pictures.mjs [address] [studio] [preview] [icon]
 * Without a name all of them are made. Set CHROME to the browser's path if it is not in the usual place.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const BASE = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:4331';
const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const wanted = process.argv.slice(2).filter((a) => !a.startsWith('http'));
const make = (name) => wanted.length === 0 || wanted.includes(name);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--hide-scrollbars'] });

async function studio(look) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1360, height: 850, deviceScaleFactor: 2 });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: look }]);
  await page.goto(`${BASE}/studio/?template=valley-run`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.board-edge');
  const button = async (text) => {
    for (const b of await page.$$('button')) if ((await b.evaluate((e) => e.textContent.trim())) === text) return b;
    throw new Error(`There is no button "${text}".`);
  };
  await (await button('Checks')).click();
  await page.waitForFunction(() => /No problems found|problem/.test(document.querySelector('.panel')?.textContent ?? ''));
  await page.mouse.move(700, 845);
  await new Promise((done) => setTimeout(done, 600));
  const picture = await page.screenshot();
  await page.close();
  return picture;
}

/** Saved together at the end, because the dev server loads every open page again when one of its pictures changes. */
async function studios() {
  const looks = ['light', 'dark'];
  const pictures = await Promise.all(looks.map(studio));
  await Promise.all(looks.map((look, i) => writeFile(file(`src/assets/studio-${look}.png`), pictures[i])));
}

async function preview() {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630 });
  await page.goto(`${BASE}/404.html`, { waitUntil: 'load' });
  // The page's own fonts and colours stay, only its contents change.
  await page.evaluate(() => {
    const el = (tag, style, text = '') => Object.assign(document.createElement(tag), { style, textContent: text });
    const root = el('div', 'position:fixed;inset:0;z-index:99;display:grid;grid-template-columns:1fr 470px;background:#fff;color:#0b1220;overflow:hidden');
    const words = el('div', 'padding:64px 0 60px 68px;display:flex;flex-direction:column');
    const brand = document.querySelector('.brand').cloneNode(true);
    brand.style = 'font-size:34px;gap:16px;margin:0;color:inherit';
    brand.querySelector('svg').setAttribute('width', 48);
    brand.querySelector('svg').setAttribute('height', 48);
    words.append(brand, el('div', 'margin-top:auto;font-size:62px;font-weight:800;font-stretch:114%;letter-spacing:-0.012em;line-height:1.04', 'Line-follower tracks, true to the millimetre'),
      el('div', 'margin-top:26px;font-size:25px;color:#525d6d', 'Draw, check, test-drive and print. Free, no account.'));
    const board = el('div', 'background:#dde1e6;display:grid;place-items:center');
    const track = Object.assign(new Image(), { src: '/pictures/valley-run.svg', id: 'track', style: 'width:400px;height:auto;box-shadow:0 2px 10px rgb(11 18 32 / .25)' });
    board.append(track);
    root.append(words, board);
    document.body.append(root);
    document.body.style.overflow = 'hidden';
  });
  await page.waitForFunction(() => document.querySelector('#track').complete && document.fonts.status === 'loaded');
  await page.screenshot({ path: file('public/images/og-default.png') });
  await page.close();
}

/** An .ico file is a short table followed by ordinary PNG pictures. */
async function icon() {
  const svg = await readFile(file('public/favicon.svg'), 'utf8');
  const sizes = [16, 32, 48];
  const pictures = [];
  const page = await browser.newPage();
  for (const size of sizes) {
    await page.setViewport({ width: size, height: size });
    await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
    pictures.push(Buffer.from(await page.screenshot({ omitBackground: true })));
  }
  await page.close();
  const table = Buffer.alloc(6 + 16 * sizes.length);
  table.writeUInt16LE(1, 2);
  table.writeUInt16LE(sizes.length, 4);
  let at = table.length;
  pictures.forEach((picture, i) => {
    const row = 6 + 16 * i;
    table.writeUInt8(sizes[i], row);
    table.writeUInt8(sizes[i], row + 1);
    table.writeUInt16LE(1, row + 4);
    table.writeUInt16LE(32, row + 6);
    table.writeUInt32LE(picture.length, row + 8);
    table.writeUInt32LE(at, row + 12);
    at += picture.length;
  });
  await writeFile(file('public/favicon.ico'), Buffer.concat([table, ...pictures]));
}

try {
  if (make('studio')) await studios();
  if (make('preview')) await preview();
  if (make('icon')) await icon();
} finally {
  await browser.close();
}
