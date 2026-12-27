/** Showing and reading lengths. Everything inside the program is millimetres. */
import type { LengthUnit } from './document/types';

const PER_UNIT: Readonly<Record<LengthUnit, number>> = { mm: 1, cm: 10, in: 25.4 };
const DECIMALS: Readonly<Record<LengthUnit, number>> = { mm: 1, cm: 2, in: 3 };

/** At most this many decimals, without trailing zeros. */
export const trimNumber = (value: number, decimals: number): string => {
  const text = value.toFixed(decimals);
  const short = text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text;
  return short === '-0' ? '0' : short;
};

export const toUnit = (mm: number, unit: LengthUnit): number => mm / PER_UNIT[unit];

/** "120 mm", "12 cm", "4.724 in" */
export const formatLength = (mm: number, unit: LengthUnit = 'mm'): string =>
  `${trimNumber(toUnit(mm, unit), DECIMALS[unit])} ${unit}`;

/** Long distances read better in metres. */
export const formatDistance = (mm: number): string =>
  Math.abs(mm) >= 1000 ? `${trimNumber(mm / 1000, 2)} m` : `${trimNumber(mm, 1)} mm`;

export const formatAngle = (deg: number): string => `${trimNumber(deg, 1)}°`;

/**
 * Reads what someone typed into a length field: "120", "12cm", "1.2 m", "4 in", "300/2 + 10".
 * A number without a unit is in the given unit. Returns millimetres, or null when it makes no sense.
 */
export function parseLength(text: string, unit: LengthUnit = 'mm'): number | null {
  return calculate(text, { mm: 1, cm: 10, m: 1000, in: 25.4, '"': 25.4, ft: 304.8, "'": 304.8 }, PER_UNIT[unit]);
}

/** Reads a plain number or a small sum. */
export const parseNumber = (text: string): number | null => calculate(text, {}, 1);

/** A tiny calculator: + − × ÷ and brackets. Written out by hand, because `eval` on typed text is never safe. */
function calculate(text: string, units: Readonly<Record<string, number>>, bare: number): number | null {
  const input = text.trim().toLowerCase().replace(/,(?=\d)/g, '.').replace(/[×x]/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  if (input === '' || input.length > 80) return null;
  let i = 0;
  let sawUnit = false;
  const skip = () => {
    while (input[i] === ' ') i++;
  };
  const value = (): number => {
    skip();
    if (input[i] === '-') {
      i++;
      return -value();
    }
    if (input[i] === '+') {
      i++;
      return value();
    }
    if (input[i] === '(') {
      i++;
      const inner = sum();
      skip();
      if (input[i] !== ')') return NaN;
      i++;
      return inner;
    }
    const m = /^(\d+\.?\d*|\.\d+)/.exec(input.slice(i));
    if (!m) return NaN;
    i += m[0].length;
    skip();
    const u = /^(mm|cm|in|ft|m|"|')/.exec(input.slice(i));
    if (u && u[0] in units) {
      i += u[0].length;
      sawUnit = true;
      return Number(m[0]) * units[u[0]];
    }
    return Number(m[0]);
  };
  const product = (): number => {
    let v = value();
    for (;;) {
      skip();
      if (input[i] === '*') {
        i++;
        v *= value();
      } else if (input[i] === '/') {
        i++;
        v /= value();
      } else return v;
    }
  };
  const sum = (): number => {
    let v = product();
    for (;;) {
      skip();
      if (input[i] === '+') {
        i++;
        v += product();
      } else if (input[i] === '-') {
        i++;
        v -= product();
      } else return v;
    }
  };
  const result = sum();
  skip();
  if (i < input.length || !Number.isFinite(result)) return null;
  return sawUnit ? result : result * bare;
}

/** "1 line", "3 lines" */
export const countOf = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
