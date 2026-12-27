/** Colours, strokes and simple style sheets, as Illustrator, Inkscape and Figma write them. */
import type { XmlNode } from './xml';

/** The properties that matter for a track. Everything else is ignored. */
const KNOWN = [
  'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'display', 'visibility', 'color', 'fill-rule',
] as const;
type Property = (typeof KNOWN)[number];
export type Style = Readonly<Partial<Record<Property, string>>>;

interface Rule { readonly selector: string; readonly weight: number; readonly style: Style }

function declarations(text: string): Style {
  const out: Partial<Record<Property, string>> = {};
  for (const part of text.split(';')) {
    const i = part.indexOf(':');
    const key = part.slice(0, i).trim().toLowerCase();
    if (i > 0 && (KNOWN as readonly string[]).includes(key)) out[key as Property] = part.slice(i + 1).replace(/!important/i, '').trim();
  }
  return out;
}

/** Reads rules for a tag, a class or an id, alone or combined. Anything more complicated is skipped. */
export function parseCss(text: string): Rule[] {
  const rules: Rule[] = [];
  for (const [, selectors, body] of text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]{1,2000})\{([^{}]*)\}/g)) {
    const style = declarations(body);
    for (const s of selectors.split(',')) {
      const selector = s.trim();
      if (!/^[\w*]*([.#][\w-]+)*$/.test(selector) || selector === '') continue;
      const ids = (selector.match(/#/g) ?? []).length;
      const classes = (selector.match(/\./g) ?? []).length;
      rules.push({ selector, weight: ids * 100 + classes * 10 + (/^\w/.test(selector) ? 1 : 0), style });
    }
  }
  return rules.map((r, i) => ({ r, i })).sort((a, b) => a.r.weight - b.r.weight || a.i - b.i).map(({ r }) => r);
}

function matches(selector: string, node: XmlNode, classes: readonly string[]): boolean {
  const [tag = '', ...parts] = selector.split(/(?=[.#])/);
  const rest = /^[.#]/.test(tag) ? [tag, ...parts] : parts;
  if (!/^[.#]/.test(tag) && tag !== '' && tag !== '*' && tag !== node.name) return false;
  return rest.every((p) => (p[0] === '.' ? classes.includes(p.slice(1)) : node.attributes.get('id') === p.slice(1)));
}

/** What a node looks like: inherited values, then its attributes, then style sheets, then its own style. */
export function styleOf(node: XmlNode, inherited: Style, rules: readonly Rule[]): Style {
  const own: Partial<Record<Property, string>> = {};
  for (const key of KNOWN) {
    const v = node.attributes.get(key);
    if (v !== undefined) own[key] = v.trim();
  }
  const classes = (node.attributes.get('class') ?? '').split(/\s+/);
  for (const r of rules) if (matches(r.selector, node, classes)) Object.assign(own, r.style);
  Object.assign(own, declarations(node.attributes.get('style') ?? ''));
  for (const key of Object.keys(own) as Property[]) if (own[key] === 'inherit') delete own[key];
  // `display` is not inherited, but nothing inside a hidden group is drawn, so callers stop there.
  return { ...inherited, ...own };
}

const NAMES: Readonly<Record<string, string>> = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', lime: '#00ff00', blue: '#0000ff', yellow: '#ffff00',
  orange: '#ffa500', gray: '#808080', grey: '#808080', silver: '#c0c0c0', navy: '#000080', cyan: '#00ffff', aqua: '#00ffff',
  magenta: '#ff00ff', purple: '#800080', brown: '#a52a2a', darkgray: '#a9a9a9', darkgrey: '#a9a9a9', lightgray: '#d3d3d3', lightgrey: '#d3d3d3',
};

/** `#rrggbb`, or null for none. Colours that cannot be read count as black, because something was drawn. */
export function colorOf(value: string | undefined, current = '#000000'): string | null {
  if (value === undefined) return null;
  const v = value.trim().toLowerCase();
  if (v === 'none' || v === 'transparent' || v === '') return null;
  if (v === 'currentcolor') return current;
  if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(v)) return v.slice(0, 7);
  if (/^#[0-9a-f]{3,4}$/.test(v)) return `#${[1, 2, 3].map((i) => v[i] + v[i]).join('')}`;
  const rgb = /^rgba?\(\s*([\d.]+)(%?)[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?/.exec(v);
  if (rgb) {
    const k = rgb[2] ? 2.55 : 1;
    return `#${[rgb[1], rgb[3], rgb[4]].map((c) => Math.min(255, Math.round(Number(c) * k)).toString(16).padStart(2, '0')).join('')}`;
  }
  return Object.hasOwn(NAMES, v) ? NAMES[v] : '#000000';
}

/** Units per inch are 96 in SVG. Bare numbers are in the drawing's own units. */
const PIXELS: Readonly<Record<string, number>> = { px: 1, pt: 96 / 72, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, q: 96 / 101.6 };

/** A length in pixels, or null when it is missing or relative to something else. */
export function lengthOf(value: string | undefined): { px: number; unit: string } | null {
  const m = /^\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*([a-z]*)\s*$/i.exec(value ?? '');
  if (!m) return null;
  const unit = m[2].toLowerCase();
  if (unit !== '' && !Object.hasOwn(PIXELS, unit)) return null;
  return { px: Number(m[1]) * (unit === '' ? 1 : PIXELS[unit]), unit };
}
