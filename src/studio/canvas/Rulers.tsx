/** Rulers along the top and the left. Drag out of one to place a guide. */
import { memo, type PointerEvent } from 'react';
import { newId } from '@/core/document/ids';
import type { LengthUnit } from '@/core/document/types';
import { currentDoc, edit, set, showDraft, useDoc, useStudio } from '../state/store';
import { type View, roundStep, toWorld } from './view';

export const RULER = 22;

const MM_PER_UNIT = { mm: 1, cm: 10, in: 25.4 } as const;

interface Tick { readonly at: number; readonly long: boolean; readonly label?: string }

function ticks(offset: number, scale: number, length: number, unit: LengthUnit): Tick[] {
  const perUnit = MM_PER_UNIT[unit];
  const step = roundStep(scale * perUnit, 64);
  const small = step / 10;
  const first = Math.floor((-offset / scale / perUnit) / small);
  const last = Math.ceil(((length - offset) / scale / perUnit) / small);
  const list: Tick[] = [];
  for (let i = first; i <= last && list.length < 1000; i++) {
    const value = i * small;
    const major = i % 10 === 0;
    list.push({ at: offset + value * perUnit * scale, long: i % 5 === 0, ...(major ? { label: String(Math.round(value * 1000) / 1000) } : {}) });
  }
  return list;
}

function beginGuide(event: PointerEvent, axis: 'x' | 'y', view: View): void {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  const canvas = (event.currentTarget as Element).closest('.canvas')!.getBoundingClientRect();
  const id = newId('g');
  const at = (e: { clientX: number; clientY: number }) => {
    const p = toWorld(view, { x: e.clientX - canvas.left, y: e.clientY - canvas.top });
    return Math.round(axis === 'x' ? p.x : p.y);
  };
  const outside = (e: { clientX: number; clientY: number }) => (axis === 'x' ? e.clientX - canvas.left : e.clientY - canvas.top) < RULER;
  const withGuide = (value: number) => {
    const doc = currentDoc();
    return { ...doc, guides: [...doc.guides, { id, axis, at: value }] };
  };
  const move = (e: globalThis.PointerEvent) => showDraft(outside(e) ? null : withGuide(at(e)));
  const stop = (e: globalThis.PointerEvent) => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', stop);
    removeEventListener('pointercancel', stop);
    if (e.type === 'pointerup' && !outside(e)) edit('Add guide', withGuide(at(e)));
    else set({ draft: null });
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', stop);
  addEventListener('pointercancel', stop);
}

export const Rulers = memo(function Rulers() {
  const view = useStudio((s) => s.view);
  const size = useStudio((s) => s.size);
  const pointer = useStudio((s) => s.pointer);
  const unit = useDoc().displayUnit;
  const across = ticks(view.x, view.scale, size.w, unit);
  const down = ticks(view.y, view.scale, size.h, unit);
  return (
    <div className="rulers" aria-hidden="true">
      <svg className="ruler ruler-x" width={size.w} height={RULER} onPointerDown={(e) => beginGuide(e, 'y', view)}>
        {across.map((t) => (
          <g key={t.at}>
            <line x1={t.at} x2={t.at} y1={t.label !== undefined ? 6 : t.long ? 13 : 17} y2={RULER} />
            {t.label !== undefined && <text x={t.at + 4} y={13}>{t.label}</text>}
          </g>
        ))}
        {pointer && <line className="ruler-pointer" x1={view.x + pointer.x * view.scale} x2={view.x + pointer.x * view.scale} y1={0} y2={RULER} />}
      </svg>
      <svg className="ruler ruler-y" width={RULER} height={size.h} onPointerDown={(e) => beginGuide(e, 'x', view)}>
        {down.map((t) => (
          <g key={t.at}>
            <line y1={t.at} y2={t.at} x1={t.label !== undefined ? 6 : t.long ? 13 : 17} x2={RULER} />
            {t.label !== undefined && <text transform={`translate(13 ${t.at - 4}) rotate(-90)`}>{t.label}</text>}
          </g>
        ))}
        {pointer && <line className="ruler-pointer" y1={view.y + pointer.y * view.scale} y2={view.y + pointer.y * view.scale} x1={0} x2={RULER} />}
      </svg>
      <span className="ruler-corner">{unit}</span>
    </div>
  );
});
