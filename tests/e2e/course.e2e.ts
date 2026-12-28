/** Checks and test drive: what the pages say has to be what the engine measures. */
import { describe, expect, it } from 'vitest';
import { factsOf } from '@/core/analysis/facts';
import { drive } from '@/core/robot/drive';
import { ROBOT_PRESETS } from '@/core/robot/profile';
import { routeProblem } from '@/core/rules/drawing';
import { checkTrack, countsOf, problemsOf } from '@/core/rules/report';
import { findRoute } from '@/core/topology/route';
import { formatDistance } from '@/core/units';
import { findTemplate } from '@/templates';
import { FIREFOX, boardOf, by, click, download, emptyBoard, keys, opened, pause, press, saved, says, textOf, visit } from './browser';

const template = (id: string) => findTemplate(id)!.build();

describe('the checks', () => {
  it('find a line that nearly meets another one, close the gap, and undo takes it back', async () => {
    const page = await visit('/studio/');
    const board = await emptyBoard(page);
    await press(page, 'Smart snap');
    for (const line of [[[300, 600], [1200, 600]], [[1220, 600], [2000, 600]]]) {
      await page.keyboard.press('p');
      for (const [x, y] of line) await board.click(x, y);
      await page.keyboard.press('Enter');
    }
    // The list is the one that the engine makes from what was saved.
    const wrong = problemsOf(checkTrack(await saved(page))).length;
    expect(wrong).toBe(2);
    await says(page, '.chip', /^2 warnings$/);
    await press(page, '2 warnings');
    const found = (count: number) => page.waitForFunction((n) => document.querySelectorAll('.finding').length === n, { timeout: 8000 }, count);
    await found(wrong);
    await press(page, 'Close the gap');
    await found(wrong - 1);
    expect(factsOf(await saved(page)).inkMm).toBeCloseTo(1700, 6);
    await keys(page, 'Control+z');
    await found(wrong);
  });

  it('say how far a line sticks out, and show it together with the edge of the board', async () => {
    const page = await visit('/studio/');
    const board = await emptyBoard(page);
    await page.keyboard.press('p');
    for (const x of [600, 1800]) await board.click(x, 1500);
    await page.keyboard.press('Enter');
    await says(page, '.chip', /^1 problem$/);
    await press(page, '1 problem');
    const { line } = await saved(page);
    await says(page, '.finding-error', new RegExp(`sticks out by ${300 + line.widthMm / 2} mm`));
    expect(await textOf(page, '.findings')).not.toMatch(/\s-\d/);

    const wide = () => page.$eval('.board-edge + rect', (e) => e.getBoundingClientRect().width);
    const before = await wide();
    await click(page, '.finding-error .finding-main');
    await page.waitForFunction((w) => document.querySelector('.board-edge + rect')!.getBoundingClientRect().width > w * 1.2, { timeout: 8000 }, before);
    const near = await boardOf(page, 2400);
    const view = await page.$eval('.canvas', (e) => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; });
    expect(near.at(600, 1200)[1]).toBeGreaterThan(view.top);
    expect(near.at(600, 1500)[1]).toBeLessThan(view.bottom);
  });

  it('compare a track with another rulebook, and put the result on paper', async () => {
    const page = await visit('/studio/?template=training-oval');
    await says(page, '.chip', /^No problems found$/);
    await press(page, 'Checks', 'tab');
    await (await page.waitForSelector(by('combobox', 'Check against')))!.select('robotchallenge-2025');
    const report = checkTrack({ ...template('training-oval'), rules: { profileId: 'robotchallenge-2025' } });
    const counts = countsOf(problemsOf(report));
    expect(counts).not.toEqual([]);
    await says(page, '.verdict', new RegExp(`^${counts.join(', ')}`));
    await says(page, '.chip', new RegExp(`^${counts[0]}$`));
    const pdf = await download(page, () => press(page, 'Report as PDF'));
    expect(pdf.name).toMatch(/^Training oval.*checks\.pdf$/);
    expect(pdf.data.subarray(0, 5).toString()).toBe('%PDF-');
  });
});

describe('the test drive', () => {
  it('says what is missing, repairs it, and then drives', async () => {
    const page = await visit('/studio/');
    const board = await emptyBoard(page);
    const canStart = (yes: boolean) => page.waitForFunction((want) => !(document.querySelector('.panel .btn-go') as HTMLButtonElement).disabled === want, { timeout: 8000 }, yes);
    await page.keyboard.press('d');
    await says(page, '.verdict', /^There is no route to drive yet/);
    await canStart(false);
    await page.keyboard.press('p');
    for (const [x, y] of [[300, 900], [1000, 900], [1400, 300], [2000, 300]]) await board.click(x, y);
    await page.keyboard.press('Enter');
    // The start and the finish are missing, one after the other. Each time the panel names what the checks name.
    for (const status of ['no-start', 'no-finish']) {
      const doc = await saved(page);
      expect(findRoute(doc).status).toBe(status);
      await says(page, '.verdict', new RegExp(`^${routeProblem(checkTrack(doc).drawing)!.title}`));
      await canStart(false);
      await press(page, 'Add it');
    }
    await canStart(true);
    // Nothing has driven yet, so there is no "last drive" to talk about.
    expect(await textOf(page, '.panel')).not.toContain('last drive');
    await click(page, '.panel .btn-go');
    const doc = await saved(page);
    expect(findRoute(doc).status).toBe('reached');
    await says(page, '.verdict', new RegExp(`^Finished in ${drive(doc).seconds.toFixed(1).replace('.', '\\.')} s`));
  });

  it.each(['valley-run', 'robotrace-practice'])('takes as long as the engine says: %s', async (id) => {
    const page = await visit(`/studio/?template=${id}`);
    await opened(page);
    await press(page, 'Test drive');
    for (const robot of ROBOT_PRESETS) {
      await (await page.waitForSelector(by('combobox', 'Kind')))!.select(robot.name);
      await click(page, '.panel .btn-go');
      const run = drive({ ...template(id), robot });
      expect(run.status).toBe('finished');
      await says(page, '.verdict', new RegExp(`^Finished in ${run.seconds.toFixed(1).replace('.', '\\.')} s`));
    }
  });

  it('shows where the robot loses the line, and runs to that place', async () => {
    const page = await visit('/studio/?template=festival-gauntlet');
    await opened(page);
    await page.keyboard.press('d');
    const run = drive(template('festival-gauntlet'));
    expect(run.status).toBe('lost');
    await says(page, '.verdict', new RegExp(`^Lost the line after ${formatDistance(run.lostS!).replace('.', '\\.')}`));
    await (await page.waitForSelector(by('combobox', 'Playback speed')))!.select('4');
    await page.waitForFunction((end) => parseFloat((document.querySelector('.player output') as HTMLElement).innerText) >= end, { timeout: 15_000 }, Math.floor(run.seconds * 10) / 10);
    await press(page, 'Show');
  });

  it('has a clock that never runs backwards', async () => {
    const page = await visit('/studio/?template=desk-track');
    await opened(page);
    await page.evaluate(() => {
      // Browsers give a frame the time when it began, and that can be before the click that asked for it.
      const real = requestAnimationFrame;
      window.requestAnimationFrame = (draw) => real((time) => draw(time - 120));
      const times: string[] = [];
      Object.assign(window, { times });
      new MutationObserver(() => { times.push(document.querySelector('.player output')?.textContent ?? ''); }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    await press(page, 'Test drive');
    await page.waitForFunction(() => parseFloat(document.querySelector('.player output')?.textContent ?? '') > 0.3);
    const times = await page.evaluate(() => (window as unknown as { times: string[] }).times.filter((t) => t !== ''));
    expect(times.filter((t) => t.startsWith('-'))).toEqual([]);
    expect(times.map(parseFloat)).toEqual(times.map(parseFloat).sort((a, b) => a - b));
  });

  it('marks a junction every time the robot comes to it, and each time can be another way', async () => {
    const page = await visit('/studio/?template=figure-eight');
    await opened(page);
    await press(page, 'Drive', 'tab');
    await page.waitForSelector('.junctions');
    expect(await page.$$eval('.junctions .link', (all) => all.map((b) => (b as HTMLElement).innerText.replace(/\s+/g, ' ')))).toEqual(['Junction 1', 'Junction 1 second time']);
    const { decisions } = findRoute(template('figure-eight'));
    for (const [i, d] of decisions.entries()) {
      const marks = await page.$$('.junction');
      expect(marks).toHaveLength(decisions.length);
      await marks[i].click();
      const doc = await saved(page);
      expect([doc.route.turns.length, findRoute(doc).decisions[i].why, findRoute(doc).decisions[i].arrive]).toEqual([1, 'chosen', d.arrive]);
      await keys(page, 'Control+z');
      expect((await saved(page)).route.turns).toEqual([]);
      await page.waitForFunction((n) => document.querySelectorAll('.junction').length === n, {}, decisions.length);
    }
  });

  it('takes another way at a junction when told to', async () => {
    const page = await visit('/studio/?template=rescue-line');
    await opened(page);
    await press(page, 'Drive', 'tab');
    await page.waitForSelector('.junctions');
    const taken = () => page.$$eval('.junctions [aria-pressed=true]', (all) => all.map((b) => (b as HTMLElement).innerText));
    const before = await taken();
    const other = await page.waitForSelector('.junctions li:first-child [aria-pressed=false]');
    const name = await other!.evaluate((b) => (b as HTMLElement).innerText);
    await other!.click();
    await page.waitForFunction((n) => (document.querySelector('.junctions [aria-pressed=true]') as HTMLElement)?.innerText === n, {}, name);
    expect((await taken())[0]).not.toBe(before[0]);
    expect((await saved(page)).route.turns).toHaveLength(1);
  });

  it.skipIf(FIREFOX)('stands still for people who asked for less motion, until they start it', async () => {
    const page = await visit('/studio/?template=desk-track', { calm: true });
    await opened(page);
    await pause(300);
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
  });
});
