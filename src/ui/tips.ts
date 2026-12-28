/**
 * The names of icons, and short explanations, for whoever rests on a control with the pointer or gets there with the
 * keyboard. There is one tag for the whole page. It lies above everything, so that no panel or window cuts it off.
 */

export type Side = 'below' | 'above' | 'right' | 'left';
interface Size { readonly width: number; readonly height: number }
interface Box { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }

/** Between a control and its tag, and between a tag and the edge of the window. */
const GAP = 7;
const EDGE = 4;
/** How long the pointer has to rest. While one tag is shown, the next one comes at once. */
const REST_MS = 450;

/** For a control that has words of its own. An icon has none, see IconButton. */
export const explain = (words: string | undefined, side?: Side, keys?: string) =>
  ({ 'data-tip': words, 'data-tip-side': side, 'data-tip-keys': keys, 'aria-description': words });

/** On the wished side of the control. Without room there, on the other side. */
function beside(start: number, end: number, size: number, room: number, before: boolean): number {
  const fitsBefore = start - GAP - size >= EDGE;
  const fitsAfter = end + GAP + size <= room - EDGE;
  return (before ? fitsBefore || !fitsAfter : fitsBefore && !fitsAfter) ? start - GAP - size : end + GAP;
}

const inside = (at: number, size: number, room: number): number => Math.round(Math.max(EDGE, Math.min(at, room - size - EDGE)));

export function placeOf(control: Box, tag: Size, side: Side, room: Size): { readonly x: number; readonly y: number } {
  const level = side === 'left' || side === 'right';
  const x = level ? beside(control.left, control.right, tag.width, room.width, side === 'left') : (control.left + control.right - tag.width) / 2;
  const y = level ? (control.top + control.bottom - tag.height) / 2 : beside(control.top, control.bottom, tag.height, room.height, side === 'above');
  return { x: inside(x, tag.width, room.width), y: inside(y, tag.height, room.height) };
}

const controlOf = (target: EventTarget | null): HTMLElement | null => (target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null);

export function startTips(): () => void {
  // Browsers from before 2024 show no names. Screen readers read them out all the same.
  if (!('popover' in HTMLElement.prototype)) return () => undefined;
  const tag = document.createElement('div');
  const words = document.createElement('span');
  const keys = document.createElement('kbd');
  tag.className = 'tip';
  tag.popover = 'manual';
  tag.ariaHidden = 'true';
  tag.append(words, keys);
  document.body.append(tag);

  /** What the pointer is on, and what the tag belongs to. */
  let over: HTMLElement | null = null;
  let owner: HTMLElement | null = null;
  let byPointer = false;
  let pressed = false;
  /** Set while the pointer rests and the tag is still to come. */
  let resting = 0;

  const close = (): void => {
    if (!owner) return;
    owner = null;
    changes.disconnect();
    tag.hidePopover();
  };

  const write = (): void => {
    if (!owner?.isConnected || !owner.dataset.tip || owner.matches('[aria-haspopup][aria-expanded="true"]')) return close();
    // Only what is new, because this is also called after every change of the page.
    if (words.textContent !== owner.dataset.tip) words.textContent = owner.dataset.tip;
    if (keys.textContent !== (owner.dataset.tipKeys ?? '')) keys.textContent = owner.dataset.tipKeys ?? '';
    const { clientWidth: width, clientHeight: height } = document.documentElement;
    const { x, y } = placeOf(owner.getBoundingClientRect(), tag.getBoundingClientRect(), (owner.dataset.tipSide as Side | undefined) ?? 'below', { width, height });
    tag.style.left = `${x}px`;
    tag.style.top = `${y}px`;
  };
  // A panel can close while its tag is shown, and "Play" becomes "Pause".
  const changes = new MutationObserver(write);

  const show = (control: HTMLElement, pointer: boolean): void => {
    close();
    owner = control;
    byPointer = pointer;
    tag.showPopover();
    changes.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-tip', 'aria-expanded'] });
    write();
  };

  const rest = (control: HTMLElement | null): void => {
    clearTimeout(resting);
    resting = control ? window.setTimeout(() => { resting = 0; show(control, true); }, REST_MS) : 0;
  };
  /** Until the pointer has been somewhere else. */
  const dismiss = (): void => { rest(null); close(); };

  const isNear = (e: PointerEvent, box: DOMRect): boolean =>
    e.clientX > box.left - GAP && e.clientX < box.right + GAP && e.clientY > box.top - GAP && e.clientY < box.bottom + GAP;

  const stop = new AbortController();
  const { signal } = stop;
  const all = { capture: true, signal };
  addEventListener('pointerover', (e) => {
    const control = e.pointerType === 'touch' || e.buttons > 0 ? null : controlOf(e.target);
    if (control === over) return;
    over = control;
    rest(owner ? null : control);
    if (control && owner) show(control, true);
  }, all);
  // Whoever enlarges a part of the screen follows the tag with the pointer, so it stays while the pointer is there.
  addEventListener('pointermove', (e) => {
    if (owner && byPointer && !over && !isNear(e, owner.getBoundingClientRect()) && !isNear(e, tag.getBoundingClientRect())) close();
  }, all);
  document.documentElement.addEventListener('pointerleave', () => { over = null; dismiss(); }, { signal });
  addEventListener('pointerdown', () => { pressed = true; dismiss(); }, all);
  addEventListener('keydown', () => { pressed = false; dismiss(); }, all);
  addEventListener('focusin', (e) => {
    const control = controlOf(e.target);
    // Later than the scrolling that brings the control into view.
    if (control && !pressed) requestAnimationFrame(() => { if (control.contains(document.activeElement)) show(control, false); });
  }, all);
  addEventListener('focusout', () => { if (!byPointer) close(); }, all);
  // While a list moves under the pointer, the pointer does not rest.
  addEventListener('scroll', () => {
    const waits = resting > 0 || (owner !== null && byPointer);
    close();
    if (waits) rest(over);
  }, all);
  for (const gone of ['resize', 'blur']) addEventListener(gone, dismiss, { signal });
  return () => { dismiss(); stop.abort(); tag.remove(); };
}
