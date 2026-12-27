/** What kind of screen this is. The widths are the ones in studio.css. */
const NARROW = '(max-width: 1080px)';

const is = (query: string): boolean => typeof matchMedia === 'function' && matchMedia(query).matches;

/** A phone held upright: the panels stand below the board. */
export const isPhone = (): boolean => is('(max-width: 767px)');

/** The panels no longer fit beside the board. */
export const isNarrow = (): boolean => is(NARROW);

/** Mostly used with fingers. */
export const isTouch = (): boolean => is('(pointer: coarse)');

/** Calls back when the window becomes narrow or wide. Returns what ends it. */
export function onWidthChange(run: () => void): () => void {
  const query = matchMedia(NARROW);
  query.addEventListener('change', run);
  return () => query.removeEventListener('change', run);
}
