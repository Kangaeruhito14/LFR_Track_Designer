/**
 * How wide text is.
 *
 * Printed text uses Helvetica, which every PDF reader has built in. Arial and Liberation Sans have
 * the same letter widths, so the canvas, SVG files and PDF files all agree.
 */

/** For CSS and SVG. All of these share the widths below. */
export const TEXT_FONT = 'Helvetica, Arial, "Liberation Sans", sans-serif';

/** Distance between lines of text, in font sizes. */
export const LINE_HEIGHT = 1.25;

/** Widths of the characters from space to tilde, in thousandths of the font size (Adobe font metrics). */
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

/** Characters beyond ASCII that turn up in track names and on printed sheets: regular and bold width. */
const OTHERS: Readonly<Record<string, readonly [number, number]>> = {
  '–': [556, 556], '—': [1000, 1000], '‘': [222, 278], '’': [222, 278], '‚': [222, 278], '“': [333, 500], '”': [333, 500], '„': [333, 500],
  '…': [1000, 1000], '•': [350, 350], '·': [278, 278], '°': [400, 400], '±': [584, 584], '×': [584, 584], '÷': [584, 584],
  '¹': [333, 333], '²': [333, 333], '³': [333, 333], '½': [834, 834], 'µ': [556, 611], '€': [556, 556], '£': [556, 556], '§': [556, 556],
  '©': [737, 737], '®': [737, 737], '™': [1000, 1000], '«': [556, 556], '»': [556, 556], 'ß': [611, 611], 'Æ': [1000, 1000], 'æ': [889, 889],
  'Ø': [778, 778], 'ø': [611, 611], 'Œ': [1000, 1000], 'œ': [944, 944], '\u00a0': [278, 278],
};

const widthOf = (char: string, table: readonly number[]): number => {
  const code = char.charCodeAt(0);
  if (code >= 32 && code <= 126) return table[code - 32];
  if (Object.hasOwn(OTHERS, char)) return OTHERS[char][table === BOLD ? 1 : 0];
  // An accent does not change the width of its letter. Other scripts get a typical width.
  const base = char.normalize('NFD').charCodeAt(0);
  return base >= 32 && base <= 126 ? table[base - 32] : 600;
};

/** Width of one line of text, mm. */
export function lineWidth(text: string, sizeMm: number, bold = false): number {
  const table = bold ? BOLD : REGULAR;
  let sum = 0;
  for (const char of text) sum += widthOf(char, table);
  return (sum * sizeMm) / 1000;
}

/** Width of the longest line, mm. */
export const textWidth = (text: string, sizeMm: number, bold = false): number =>
  Math.max(...text.split('\n').map((line) => lineWidth(line, sizeMm, bold)));

/** Breaks text into lines that fit. A word longer than a whole line is cut. */
export function wrapText(text: string, sizeMm: number, widthMm: number, bold = false): string[] {
  const fits = (line: string) => lineWidth(line, sizeMm, bold) <= widthMm;
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const longer = line === '' ? word : `${line} ${word}`;
      if (fits(longer)) {
        line = longer;
        continue;
      }
      if (line !== '') out.push(line);
      let rest = [...word];
      while (rest.length > 1 && !fits(rest.join(''))) {
        let n = rest.length - 1;
        while (n > 1 && !fits(rest.slice(0, n).join(''))) n--;
        out.push(rest.slice(0, n).join(''));
        rest = rest.slice(n);
      }
      line = rest.join('');
    }
    out.push(line);
  }
  return out;
}

/** The first characters of a text, with an ellipsis when something was cut off. */
export function shorten(text: string, sizeMm: number, widthMm: number, bold = false): string {
  if (lineWidth(text, sizeMm, bold) <= widthMm) return text;
  const chars = [...text];
  while (chars.length > 1 && lineWidth(`${chars.join('').trimEnd()}…`, sizeMm, bold) > widthMm) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}
