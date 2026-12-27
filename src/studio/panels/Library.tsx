/** Ready-made parts. Click one and then the board, or drag it over. */
import { type PointerEvent, memo, useState } from 'react';
import { CATALOG } from '@/core/components/catalog';
import { previewOf } from '@/core/components/preview';
import { type Item, SPAN_HINT, SPAN_NAME, itemName } from '@/core/document/make';
import { MARKER_PRESETS, PROP_PRESETS } from '@/core/document/presets';
import type { MarkerKind, PropKind, SpanKind } from '@/core/document/types';
import { Icon, type IconName } from '@/ui/Icon';
import { atOf, isOverCanvas } from '../canvas/pointer';
import { SceneView } from '../canvas/SceneView';
import { runCommand } from '../commands/table';
import { get, useStudio } from '../state/store';
import { toWorld } from '../canvas/view';
import { switchTool } from '../tools';
import { arm, placeTool, put } from '../tools/place';

interface Entry { readonly item: Item; readonly about: string }

const parts = (...kinds: string[]): Entry[] => kinds.map((kind) => ({ item: { type: 'component', kind }, about: CATALOG.find((c) => c.kind === kind)!.about }));
const group = (name: 'junctions' | 'circuits'): Entry[] => parts(...CATALOG.filter((c) => c.group === name).map((c) => c.kind));

const PATTERNS = ['zigzag', 'battlement', 'humps', 'wave', 'serpentine', 'spiral'];
const SECTIONS: readonly { readonly name: string; readonly entries: readonly Entry[] }[] = [
  { name: 'Straights and bends', entries: parts(...CATALOG.filter((c) => c.group === 'sections' && !PATTERNS.includes(c.kind)).map((c) => c.kind)) },
  { name: 'Patterns', entries: parts(...PATTERNS) },
  { name: 'Junctions', entries: group('junctions') },
  { name: 'Complete laps', entries: group('circuits') },
  { name: 'Start, finish, markers', entries: (Object.keys(MARKER_PRESETS) as MarkerKind[]).map((kind) => ({ item: { type: 'marker', kind }, about: MARKER_PRESETS[kind].hint })) },
  { name: 'Changes to the line', entries: (Object.keys(SPAN_NAME) as SpanKind[]).map((kind) => ({ item: { type: 'span', kind }, about: SPAN_HINT[kind] })) },
  { name: 'Objects on the mat', entries: (Object.keys(PROP_PRESETS) as PropKind[]).map((kind) => ({ item: { type: 'prop', kind }, about: PROP_PRESETS[kind].hint })) },
];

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
  if (get().tool === 'place' && get().item?.kind === item.kind && get().item?.type === item.type) switchTool('select');
  else {
    switchTool('select');
    arm(item);
  }
}

const Tile = memo(function Tile({ entry, on }: { entry: Entry; on: boolean }) {
  const { item, about } = entry;
  const { scene, viewBox } = previewOf(item);
  const name = itemName(item);
  return (
    <button
      type="button" className={`tile${on ? ' is-on' : ''}`} title={about} aria-pressed={on} onPointerDown={(e) => dragOut(e, item)}
      onClick={(e) => { if (e.detail === 0) putInMiddle(item); else choose(item); }}
    >
      <svg viewBox={viewBox} aria-hidden="true"><SceneView scene={scene} assets={{}} name={`${item.type}-${item.kind}`} /></svg>
      <span>{name}</span>
    </button>
  );
});

function Extra({ icon, name, about, onClick }: { icon: IconName; name: string; about: string; onClick: () => void }) {
  return <button type="button" className="tile tile-tool" title={about} onClick={onClick}><Icon name={icon} size={26} /><span>{name}</span></button>;
}

export function Library() {
  const [search, setSearch] = useState('');
  const item = useStudio((s) => (s.tool === 'place' ? s.item : null));
  const words = search.trim().toLowerCase();
  const fits = (e: Entry): boolean => words === '' || `${itemName(e.item)} ${e.about}`.toLowerCase().includes(words);
  const sections = SECTIONS.map((s) => ({ ...s, entries: s.entries.filter(fits) })).filter((s) => s.entries.length > 0);
  return (
    <div className="library">
      <label className="search">
        <Icon name="search" size={16} />
        <input type="search" placeholder="Search parts" aria-label="Search parts" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      {sections.map((s) => (
        <details key={s.name} open className="section">
          <summary>{s.name}</summary>
          <div className="tiles">
            {s.entries.map((e) => <Tile key={`${e.item.type} ${e.item.kind}`} entry={e} on={item?.type === e.item.type && item.kind === e.item.kind} />)}
          </div>
        </details>
      ))}
      {words === '' && (
        <details open className="section">
          <summary>Areas, text, pictures</summary>
          <div className="tiles">
            <Extra icon="area" name="Dark area" about="Drag a block. Lines that run through it turn light" onClick={() => switchTool('area')} />
            <Extra icon="text" name="Text" about="A label or the name of the event" onClick={() => switchTool('text')} />
            <Extra icon="image" name="Logo" about="A PNG, JPEG or WebP picture that prints with the track" onClick={() => runCommand('addPicture')} />
            <Extra icon="pen" name="Photo to trace" about="A photo or scan to draw over. It never prints" onClick={() => runCommand('addPhoto')} />
          </div>
        </details>
      )}
      {sections.length === 0 && <p className="empty">Nothing is called “{search.trim()}”. Draw it with the pen (P) instead.</p>}
    </div>
  );
}
