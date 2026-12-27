/** Turns browser events into places on the board. */
import { get } from '../state/store';
import type { At } from '../tools/tool';
import { isMac } from '../commands/keys';
import { toWorld } from './view';

export const canvasElement = (): HTMLElement | null => document.querySelector<HTMLElement>('.canvas');

const NEAR_PX = { mouse: 7, touch: 14 } as const;

type Source = Pick<MouseEvent, 'clientX' | 'clientY' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'> & { readonly pointerType?: string };

export function atOf(event: Source): At {
  const box = canvasElement()?.getBoundingClientRect() ?? { left: 0, top: 0 };
  const screen = { x: event.clientX - box.left, y: event.clientY - box.top };
  const { view } = get();
  const touch = event.pointerType === 'touch';
  return {
    screen, p: toWorld(view, screen), shift: event.shiftKey, alt: event.altKey, mod: isMac() ? event.metaKey : event.ctrlKey, touch,
    near: (touch ? NEAR_PX.touch : NEAR_PX.mouse) / view.scale,
  };
}

export function isOverCanvas(event: { clientX: number; clientY: number }): boolean {
  const over = document.elementFromPoint(event.clientX, event.clientY);
  return over?.closest('.canvas') != null;
}
