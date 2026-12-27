/** The result of the checks as pages that can be printed, filed and argued about. */
import type { TrackDocument } from '../document/types';
import * as B from '../geometry/bounds';
import type { Vec } from '../geometry/vec';
import { show } from '../rules/checks/check';
import { type Problem, STATUS_TEXT, problemsOf } from '../rules/report';
import type { RuleReport, RuleResult } from '../rules/types';
import { type SceneNode, circle } from '../scene/nodes';
import { shorten, wrapText } from '../text';
import { trimNumber } from '../units';
import { INK, MUTED, type WordOptions, rectangle, rule, rules, words } from './marks';
import type { PaperSize } from './options';
import { factRows } from './overview';
import type { Page, View } from './page';

const OUTCOME: Readonly<Record<RuleResult['outcome'], string>> = {
  pass: 'OK', problem: 'Problem', manual: 'Check by hand', unspecified: 'Not in the rulebook', 'not-applicable': 'Does not apply',
};
const SEVERITY = { error: 'Error', warning: 'Warning', info: 'Note' } as const;

const M = 16;
/** Room for the last line on every page. */
const FOOT = 12;

/** Fills pages from top to bottom, and starts a new one when something does not fit. */
class Flow {
  readonly pages: { marks: SceneNode[]; view?: View }[] = [];
  y = 0;
  constructor(readonly widthMm: number, readonly heightMm: number) {
    this.newPage();
  }
  get inner(): number {
    return this.widthMm - 2 * M;
  }
  get page(): { marks: SceneNode[]; view?: View } {
    return this.pages[this.pages.length - 1];
  }
  newPage(): void {
    this.pages.push({ marks: [] });
    this.y = M;
  }
  /** Makes sure this much fits on the current page. */
  need(mm: number): void {
    if (this.y + mm > this.heightMm - M - FOOT) this.newPage();
  }
  put(...nodes: SceneNode[]): void {
    this.page.marks.push(...nodes);
  }
  text(text: string, size: number, options: WordOptions & { x?: number; width?: number; after?: number } = {}): void {
    const x = options.x ?? 0;
    for (const line of wrapText(text, size, options.width ?? this.inner - x, options.bold)) {
      this.need(size * 1.4);
      this.put(words(M + x, this.y + size, line, size, options));
      this.y += size * 1.4;
    }
    this.y += options.after ?? 0;
  }
  heading(text: string): void {
    this.need(20);
    this.y += 5;
    this.text(text, 5, { bold: true, after: 1.5 });
  }
}

const place = (p: Vec): string => `x ${trimNumber(p.x, 0)}, y ${trimNumber(p.y, 0)} mm`;

/** `date` is printed as given, for example "27 December 2026". */
export function reportPages(doc: TrackDocument, report: RuleReport, paper: PaperSize, date: string): Page[] {
  const flow = new Flow(paper.widthMm, paper.heightMm);
  const { profile } = report;
  const problems = problemsOf(report);

  flow.text(shorten(doc.title, 8, flow.inner, true), 8, { bold: true, after: 1 });
  const credits = [doc.titleBlock.event, doc.titleBlock.designer && `Designed by ${doc.titleBlock.designer}`, `Checked ${date}`];
  flow.text(credits.filter(Boolean).join('  ·  '), 3.6, { color: MUTED, after: 4 });
  flow.text(STATUS_TEXT[report.status], 6, { bold: true, after: 1 });
  flow.text(`Rulebook: ${profile.name}, ${profile.organiser}, ${profile.edition}.`, 3.6);
  if (profile.sourceUrl) flow.text(`${profile.sourceUrl}${profile.readOn ? ` (read ${profile.readOn})` : ''}`, 3.2, { color: MUTED });
  if (doc.rules.custom) flow.text('The rules were edited for this track.', 3.6);
  flow.y += 4;

  // The track, with the number of the problem at every place.
  const { widthMm: W, heightMm: H } = doc.board;
  const scale = Math.min(flow.inner / W, 92 / H);
  const at = { x: M + (flow.inner - W * scale) / 2, y: flow.y };
  flow.page.view = { area: B.rect(0, 0, W, H), ...at, scale };
  flow.put(rules([rectangle(at.x, at.y, W * scale, H * scale)], 0.3, INK));
  const taken: Vec[] = [];
  problems.forEach((problem, i) => {
    for (const { at: [p] } of problem.places) {
      if (!p || p.x < 0 || p.y < 0 || p.x > W || p.y > H) continue;
      const c = { x: at.x + p.x * scale, y: at.y + p.y * scale };
      // Numbers on top of each other cannot be read. The list still counts every place.
      if (taken.some((t) => Math.hypot(t.x - c.x, t.y - c.y) < 3.6)) continue;
      taken.push(c);
      flow.put(
        { kind: 'shape', id: '', contours: [circle(c, 2.1)], fill: problem.severity === 'info' ? '#0369a1' : '#b91c1c', stroke: { color: '#ffffff', widthMm: 0.4, join: 'round' } },
        words(c.x, c.y + 0.95, String(i + 1), i < 9 ? 2.8 : 2.3, { align: 'middle', bold: true, color: '#ffffff' }),
      );
    }
  });
  flow.y += H * scale + 6;

  const facts = factRows(doc);
  facts.forEach(([name, value], i) => flow.put(
    words(M + (i * flow.inner) / facts.length, flow.y + 2.6, name, 2.6, { color: MUTED }),
    words(M + (i * flow.inner) / facts.length, flow.y + 7, shorten(value, 3.4, flow.inner / facts.length - 2, true), 3.4, { bold: true }),
  ));
  flow.y += 10;

  if (problems.length > 0) {
    flow.heading('What was found');
    problems.forEach((p, i) => problemRow(flow, p, i + 1));
  }

  flow.heading('Rule by rule');
  if (report.rules.length === 0) flow.text('The drawing is empty, so nothing was compared with the rules.', 3.4);
  for (const r of report.rules) ruleRow(flow, r);

  const total = flow.pages.length;
  return flow.pages.map(({ marks, view }, i) => ({
    widthMm: paper.widthMm, heightMm: paper.heightMm, label: `Report ${i + 1}`, ...(view ? { view } : {}),
    marks: [
      ...marks,
      rule({ x: M, y: paper.heightMm - M - 6 }, { x: paper.widthMm - M, y: paper.heightMm - M - 6 }, 0.2, MUTED),
      words(M, paper.heightMm - M - 1.5, 'This report measures the drawing. It is not an approval by the organiser.', 2.8, { color: MUTED }),
      words(paper.widthMm - M, paper.heightMm - M - 1.5, `${i + 1} / ${total}`, 2.8, { align: 'end', color: MUTED }),
    ],
  }));
}

/** So many places are listed with where they are. */
const LISTED = 24;

function problemRow(flow: Flow, problem: Problem, number: number): void {
  const x = 8;
  const { places } = problem;
  const count = places.length + problem.more;
  const [only] = places;
  const detail = `${count === 1 ? only.detail : problem.detail}${problem.clause ? ` Rule ${problem.clause}.` : ''}`.trim();
  flow.need(5 + wrapText(detail, 3.2, flow.inner - x).length * 4.5);
  flow.put(words(M, flow.y + 3.6, String(number), 3.6, { bold: true }));
  const where = count > 1 ? `, in ${count} places` : only.at[0] ? `, ${place(only.at[0])}` : '';
  flow.text(`${problem.title}  (${SEVERITY[problem.severity]}${where})`, 3.6, { x, bold: true });
  if (detail) flow.text(detail, 3.2, { x, after: count > 1 ? 0.4 : 1.6 });
  if (count === 1) return;
  const spots = places.slice(0, LISTED).map((f) =>
    [f.measured !== undefined && f.unit !== undefined ? show(f.measured, f.unit) : '', f.at[0] ? `at ${trimNumber(f.at[0].x, 0)}, ${trimNumber(f.at[0].y, 0)}` : ''].filter(Boolean).join(' '));
  const rest = count - Math.min(places.length, LISTED);
  flow.text(`${spots.filter(Boolean).join('  ·  ')}${rest > 0 ? `  ·  and ${rest} more` : ''}`, 2.8, { x, color: MUTED, after: 1.6 });
}

function ruleRow(flow: Flow, r: RuleResult): void {
  const cols = { text: flow.inner * 0.47, measured: flow.inner * 0.26, outcome: flow.inner * 0.17 };
  const cells = [
    { x: 0, lines: wrapText(r.item.text, 3.2, cols.text - 3), bold: false },
    { x: cols.text, lines: wrapText(r.measured ?? '', 3.2, cols.measured - 3), bold: false },
    { x: cols.text + cols.measured, lines: wrapText(OUTCOME[r.outcome], 3.2, cols.outcome - 3, r.outcome === 'problem'), bold: r.outcome === 'problem' },
    { x: cols.text + cols.measured + cols.outcome, lines: wrapText(r.item.clause ? `Rule ${r.item.clause}` : '', 2.8, flow.inner * 0.1), bold: false },
  ];
  const height = Math.max(...cells.map((c) => c.lines.length)) * 4.4 + 2.4;
  flow.need(height);
  flow.put(rule({ x: M, y: flow.y }, { x: M + flow.inner, y: flow.y }, 0.1, '#d1d5db'));
  for (const c of cells) {
    c.lines.forEach((line, i) => {
      if (line) flow.put(words(M + c.x, flow.y + 4.2 + i * 4.4, line, 3.2, { bold: c.bold }));
    });
  }
  flow.y += height;
}
