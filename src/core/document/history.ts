/**
 * Undo and redo.
 *
 * History is a list of whole documents. That sounds heavy but is not: documents share everything
 * that did not change, so a step costs about as much as the element it touched.
 */
export interface Step<T> {
  readonly state: T;
  /** What the user did, shown in the menu: "Undo move". */
  readonly label: string;
}

export interface History<T> {
  readonly past: readonly Step<T>[];
  readonly present: T;
  readonly future: readonly Step<T>[];
  /** Steps with the same key that follow each other directly become one. */
  readonly mergeKey?: string;
}

const LIMIT = 200;

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [] });

export function commit<T>(h: History<T>, next: T, label: string, mergeKey?: string): History<T> {
  if (next === h.present) return h;
  if (mergeKey !== undefined && mergeKey === h.mergeKey && h.past.length > 0) return { ...h, present: next, future: [] };
  return { past: [...h.past.slice(-(LIMIT - 1)), { state: h.present, label }], present: next, future: [], mergeKey };
}

export function undo<T>(h: History<T>): History<T> {
  const last = h.past[h.past.length - 1];
  if (!last) return h;
  return { past: h.past.slice(0, -1), present: last.state, future: [{ state: h.present, label: last.label }, ...h.future] };
}

export function redo<T>(h: History<T>): History<T> {
  const next = h.future[0];
  if (!next) return h;
  return { past: [...h.past, { state: h.present, label: next.label }], present: next.state, future: h.future.slice(1) };
}
