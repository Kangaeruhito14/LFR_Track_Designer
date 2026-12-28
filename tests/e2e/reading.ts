/** What makes a page hard to use for people who do not see it well, measured on the page as it is shown. */
import type { Page } from 'puppeteer-core';
import { FIREFOX } from './browser';

/** Texts with less contrast than WCAG 2.2 AA asks for: 4.5 to 1, or 3 to 1 when they are large. */
export const hardToRead = (page: Page): Promise<string[]> => page.evaluate(() => {
  const pixel = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
  type Rgba = [number, number, number, number];
  const read = (color: string): Rgba => {
    pixel.clearRect(0, 0, 1, 1);
    pixel.fillStyle = color;
    pixel.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top: Rgba, below: Rgba): Rgba => [0, 1, 2].map((i) => top[i] * top[3] + below[i] * (1 - top[3])).concat(1) as Rgba;
  const light = ([r, g, b]: Rgba) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const behind = (e: Element | null): Rgba => {
    if (!e) return read(getComputedStyle(document.documentElement).colorScheme.includes('dark') ? '#121212' : '#fff');
    const own = read(getComputedStyle(e).backgroundColor);
    return own[3] === 1 ? own : over(own, behind(e.parentElement));
  };
  const wrong = new Set<string>();
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const text = texts.currentNode.textContent!.trim();
    const e = texts.currentNode.parentElement!;
    // Rules for contrast leave out what is switched off. Drawings have words for screen readers of their own.
    if (!text || e.closest('svg, script, style, noscript, option, [disabled], [aria-hidden=true], .visually-hidden')) continue;
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const style = getComputedStyle(e);
    const ground = behind(e);
    const [a, b] = [light(over(read(style.color), ground)), light(ground)].sort((x, y) => y - x);
    const size = parseFloat(style.fontSize);
    const enough = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
    const ratio = (a + 0.05) / (b + 0.05);
    if (ratio < enough) wrong.add(`${ratio.toFixed(2)} for “${text.slice(0, 40)}”`);
  }
  return [...wrong];
});

/** Scroll bars that should not be there: sideways, where nobody looks, or one inside another, where nobody knows which to use. */
export const badScrolling = (page: Page): Promise<string[]> => page.evaluate(() => {
  const all = [...document.querySelectorAll<HTMLElement>('body *')].filter((e) => e.checkVisibility() && !e.matches('input, textarea, select'));
  const name = (e: Element) => `${e.tagName.toLowerCase()}.${e.classList[0] ?? ''}`;
  const bars = /auto|scroll/;
  const down = all.filter((e) => e.scrollHeight > e.clientHeight && bars.test(getComputedStyle(e).overflowY));
  return [
    ...all.filter((e) => e.scrollWidth > e.clientWidth && bars.test(getComputedStyle(e).overflowX)).map((e) => `${name(e)} can be scrolled ${e.scrollWidth - e.clientWidth} px sideways`),
    ...down.flatMap((e) => down.filter((o) => o !== e && o.contains(e)).map((o) => `${name(e)} scrolls inside ${name(o)}, which scrolls by ${o.scrollHeight - o.clientHeight} px`)),
  ];
});

/** Buttons, links and fields that a screen reader can only call "button", "link" or "field". Only Chrome can be asked. */
export async function nameless(page: Page): Promise<string[]> {
  if (FIREFOX) return [];
  const cdp = await page.createCDPSession();
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  const kinds = new Set(['button', 'link', 'textbox', 'searchbox', 'combobox', 'checkbox', 'radio', 'slider', 'spinbutton', 'menuitem', 'tab', 'dialog', 'img', 'image']);
  return nodes.filter((n) => !n.ignored && kinds.has(n.role?.value as string) && !(n.name?.value as string | undefined)?.trim()).map((n) => `${n.role!.value} without a name`);
}

/** Controls that are hard to hit: smaller than `least` pixels in one direction, and close to another one. */
export const tooSmall = (page: Page, least = 24): Promise<string[]> => page.evaluate((least) => {
  const controls = [...document.querySelectorAll<HTMLElement>('button, a[href], input:not([type=hidden]), select, summary, [role=option]')].filter((e) => {
    const top = document.querySelector('dialog[open]');
    return e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('.visually-hidden, p, li, [disabled]') && (!top || top.contains(e));
  });
  const boxes = controls.map((e) => (e.closest('label') ?? e).getBoundingClientRect());
  // What is scrolled away, or cut off, can lie where something else is on the screen. The two are no neighbours.
  const places = controls.map((e, i) => {
    let scroller = e.parentElement;
    while (scroller && getComputedStyle(scroller).overflowY === 'visible') scroller = scroller.parentElement;
    const frame = scroller?.getBoundingClientRect();
    return { scroller, away: frame !== undefined && (boxes[i].top < frame.top || boxes[i].bottom > frame.bottom) };
  });
  const together = (i: number, j: number): boolean => places[i].scroller === places[j].scroller || !(places[i].away || places[j].away);
  return controls.flatMap((e, i) => {
    const b = boxes[i];
    if (b.width === 0 || (b.width >= least - 0.5 && b.height >= least - 0.5)) return [];
    // A small one is fine when a circle of that size around it touches no other.
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    const near = boxes.some((o, j) => j !== i && o.width > 0 && together(i, j) && Math.hypot(Math.max(o.left - x, 0, x - o.right), Math.max(o.top - y, 0, y - o.bottom)) < least / 2);
    return near ? [`${Math.round(b.width)} × ${Math.round(b.height)} px for “${(e.getAttribute('aria-label') ?? e.innerText).trim().slice(0, 30)}”`] : [];
  });
}, least);
