/** A part in the library: a picture with its name. Click it and then the board, or drag it over. */
import { type PointerEvent, memo } from 'react';
import { previewOf } from '@/core/components/preview';
import { type Item, itemName } from '@/core/document/make';
import { explain } from '@/ui/tips';
import { atOf, isOverCanvas } from '../canvas/pointer';
import { SceneView } from '../canvas/SceneView';
import { toWorld } from '../canvas/view';
import { get } from '../state/store';
import { switchTool } from '../tools';
import { arm, placeTool, put } from '../tools/place';

export const isSame = (a: Item | null, b: Item): boolean => a?.type === b.type && a.kind === b.kind;

/** Dragging a part out of the library shows it on the board, just as clicking does. */
function dragOut(event: PointerEvent, item: Item): void {
  if (event.button !== 0 || event.pointerType === 'touch') return;
  const from = { x: event.clientX, y: event.clientY };
  let active = false;
  const move = (e: globalThis.PointerEvent) => {
    if (!active && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 5) return;
    if (!active) {
      active = true;
      switchTool('select');
      arm(item);
    }
    if (isOverCanvas(e)) placeTool.hover?.(atOf(e));
    else placeTool.leave?.();
  };
  const stop = (e: globalThis.PointerEvent) => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', stop);
    removeEventListener('pointercancel', stop);
    if (!active) return;
    // The click that ends a drag must not pick the part up again.
    const swallow = (c: MouseEvent) => c.stopPropagation();
    addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', swallow, { capture: true }), 0);
    if (e.type !== 'pointerup' || !isOverCanvas(e) || !put(atOf(e), false)) switchTool('select');
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', stop);
  addEventListener('pointercancel', stop);
}

/** With the keyboard there is no pointer to follow, so the part goes to the middle of the view. */
function putInMiddle(item: Item): void {
  const { size, view } = get();
  const screen = { x: size.w / 2, y: size.h / 2 };
  arm(item);
  const placed = put({ p: toWorld(view, screen), screen, shift: false, alt: false, mod: false, touch: false, near: 1000 / view.scale }, false);
  if (!placed) switchTool('select');
}

function choose(item: Item): void {
  const again = get().tool === 'place' && isSame(get().item, item);
  switchTool('select');
  if (!again) arm(item);
}

const NONE = {};

export function ItemPicture({ item }: { item: Item }) {
  const { scene, viewBox } = previewOf(item);
  return <svg viewBox={viewBox} aria-hidden="true"><SceneView scene={scene} assets={item.type === 'own' ? item.part.assets : NONE} name={`${item.type}-${item.kind}`} /></svg>;
}

export const Tile = memo(function Tile({ item, about, on }: { item: Item; about: string; on: boolean }) {
  return (
    <button
      type="button" className={`tile${on ? ' is-on' : ''}`} {...explain(about)} aria-pressed={on} onPointerDown={(e) => dragOut(e, item)}
      onClick={(e) => { if (e.detail === 0) putInMiddle(item); else choose(item); }}
    >
      <ItemPicture item={item} />
      <span>{itemName(item)}</span>
    </button>
  );
});
