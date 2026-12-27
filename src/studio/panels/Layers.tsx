/** Everything on the board as a list. Also the way to reach what is locked, hidden or covered. */
import { type MouseEvent, memo, useCallback, useRef, useState } from 'react';
import { attachedTo, removeElements } from '@/core/document/edit';
import { newId } from '@/core/document/ids';
import { nameOf } from '@/core/document/make';
import type { Layer, TrackDocument, TrackElement } from '@/core/document/types';
import { countOf } from '@/core/units';
import { IconButton } from '@/ui/Button';
import { ask } from '@/ui/Confirm';
import { Icon, type IconName } from '@/ui/Icon';
import { setFlag } from '../commands/arrange';
import { edit, get, select, set, toggle, useDoc, useStudio } from '../state/store';
import { TextField } from '../ui/controls';
import { FloatingMenu, type MenuEntry } from '../ui/Menu';

const MOST_ROWS = 200;

const ICON: Readonly<Record<TrackElement['type'], IconName>> = {
  path: 'curve', component: 'library', span: 'minus', marker: 'target', zone: 'area', prop: 'board', text: 'text', image: 'image', dimension: 'measure',
};

const changeLayer = (id: string, change: Partial<Layer>, label: string): void => {
  edit(label, (doc) => ({ ...doc, layers: doc.layers.map((l) => (l.id === id ? { ...l, ...change } : l)) }));
};

function moveLayer(doc: TrackDocument, id: string, by: number): TrackDocument {
  const layers = [...doc.layers];
  const i = layers.findIndex((l) => l.id === id);
  const j = i + by;
  if (j < 0 || j >= layers.length) return doc;
  [layers[i], layers[j]] = [layers[j], layers[i]];
  return { ...doc, layers };
}

async function removeLayer(layer: Layer, inside: readonly TrackElement[]): Promise<void> {
  const ids = new Set(inside.map((e) => e.id));
  if (ids.size > 0) {
    const along = [...attachedTo(get().history.present, ids)].filter((id) => !ids.has(id)).length;
    const go = await ask({
      title: `Delete the layer “${layer.name}”?`, danger: true, yes: 'Delete layer',
      text: `${countOf(ids.size + along, 'thing')} on it will be deleted as well. You can undo this.`,
    });
    if (!go) return;
  }
  edit('Delete layer', (doc) => {
    const next = ids.size > 0 ? removeElements(doc, ids) : doc;
    return { ...next, layers: next.layers.filter((l) => l.id !== layer.id) };
  });
}

function pick(event: MouseEvent, id: string): void {
  if (get().tool !== 'select') set({ tool: 'select' });
  if (event.shiftKey || event.ctrlKey || event.metaKey) toggle([id]);
  else select([id]);
}

const Row = memo(function Row({ element, on }: { element: TrackElement; on: boolean }) {
  const name = nameOf(element);
  return (
    <li className={`row${on ? ' is-on' : ''}${element.hidden ? ' is-off' : ''}`}>
      <button type="button" className="row-main" aria-pressed={on} onClick={(e) => pick(e, element.id)} onPointerEnter={() => set({ hovered: element.id })} onPointerLeave={() => set({ hovered: null })}>
        <Icon name={ICON[element.type]} size={15} /><span>{name}</span>
      </button>
      <IconButton className={element.locked ? 'is-set' : ''} icon={element.locked ? 'lock' : 'unlock'} size={15} label={element.locked ? `Unlock ${name}` : `Lock ${name}`} tip="left" onClick={() => setFlag(element.id, 'locked', !element.locked)} />
      <IconButton className={element.hidden ? 'is-set' : ''} icon={element.hidden ? 'eyeOff' : 'eye'} size={15} label={element.hidden ? `Show ${name}` : `Hide ${name}`} tip="left" onClick={() => setFlag(element.id, 'hidden', !element.hidden)} />
    </li>
  );
});

function LayerBlock({ layer, inside, first, last }: { layer: Layer; inside: readonly TrackElement[]; first: boolean; last: boolean }) {
  const selection = useStudio((s) => s.selection);
  const [open, setOpen] = useState(true);
  const [renaming, setRenaming] = useState(false);
  const [all, setAll] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const openMenu = () => {
    const box = more.current!.getBoundingClientRect();
    setMenu({ x: box.right - 200, y: box.bottom + 2 });
  };
  const selectAll = () => select(inside.filter((e) => !e.locked).map((e) => e.id));
  const move = (by: number) => edit('Move layer', (doc) => moveLayer(doc, layer.id, by));
  const entries: MenuEntry[] = [
    { label: 'Rename', icon: 'text', run: () => setRenaming(true) },
    { label: 'Select what is on it', icon: 'select', off: inside.length === 0, run: selectAll },
    '-',
    { label: 'Move up', icon: 'up', off: first, run: () => move(1) },
    { label: 'Move down', icon: 'down', off: last, run: () => move(-1) },
    '-',
    { label: 'Delete layer', icon: 'trash', off: first && last, run: () => void removeLayer(layer, inside) },
  ];
  const rows = [...inside].reverse();
  return (
    <section className={`layer${layer.visible ? '' : ' is-off'}`}>
      <header>
        <IconButton icon={open ? 'down' : 'right'} size={14} label={open ? `Close ${layer.name}` : `Open ${layer.name}`} aria-expanded={open} tip="right" onClick={() => setOpen(!open)} />
        {renaming ? (
          <span className="layer-name" onBlur={() => setRenaming(false)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') setRenaming(false); }}>
            <TextField bare ready label="Layer name" value={layer.name} maxLength={60} onChange={(name) => { if (name.trim()) changeLayer(layer.id, { name: name.trim() }, 'Rename layer'); }} />
          </span>
        ) : (
          <button type="button" className="layer-name" title="Click to select what is on it. Double-click to rename it" onDoubleClick={() => setRenaming(true)} onClick={selectAll}>
            {layer.name} <small>{inside.length}</small>
          </button>
        )}
        <IconButton icon="print" size={15} className={layer.prints ? '' : 'is-set is-crossed'} label={layer.prints ? 'Prints. Click to keep this layer off the print' : 'Does not print. Click to print this layer'} pressed={layer.prints} tip="left" onClick={() => changeLayer(layer.id, { prints: !layer.prints }, 'Change layer')} />
        <IconButton icon={layer.locked ? 'lock' : 'unlock'} size={15} className={layer.locked ? 'is-set' : ''} label={layer.locked ? 'Unlock layer' : 'Lock layer'} tip="left" onClick={() => changeLayer(layer.id, { locked: !layer.locked }, layer.locked ? 'Unlock layer' : 'Lock layer')} />
        <IconButton icon={layer.visible ? 'eye' : 'eyeOff'} size={15} className={layer.visible ? '' : 'is-set'} label={layer.visible ? 'Hide layer' : 'Show layer'} tip="left" onClick={() => changeLayer(layer.id, { visible: !layer.visible }, layer.visible ? 'Hide layer' : 'Show layer')} />
        <IconButton ref={more} icon="more" size={15} label={`More for ${layer.name}`} aria-haspopup="menu" aria-expanded={menu !== null} tip="left" onClick={menu ? closeMenu : openMenu} />
      </header>
      {menu && <FloatingMenu x={menu.x} y={menu.y} label={layer.name} entries={entries} onClose={closeMenu} button={more} />}
      {open && (
        <ul>
          {rows.slice(0, all ? rows.length : MOST_ROWS).map((e) => <Row key={e.id} element={e} on={selection.has(e.id)} />)}
          {rows.length > MOST_ROWS && !all && <li><button type="button" className="link" onClick={() => setAll(true)}>Show {rows.length - MOST_ROWS} more</button></li>}
          {rows.length === 0 && <li className="layer-empty">Empty</li>}
        </ul>
      )}
    </section>
  );
}

export function Layers() {
  const doc = useDoc();
  const byLayer = new Map<string, TrackElement[]>(doc.layers.map((l) => [l.id, []]));
  for (const e of doc.elements) byLayer.get(e.layerId)?.push(e);
  const layers = [...doc.layers].reverse();
  return (
    <div className="layers">
      {layers.map((l, i) => <LayerBlock key={l.id} layer={l} inside={byLayer.get(l.id) ?? []} first={i === 0} last={i === layers.length - 1} />)}
      <button
        type="button" className="link layer-add"
        onClick={() => edit('Add layer', (d) => ({ ...d, layers: [...d.layers, { id: newId('l'), name: `Layer ${d.layers.length + 1}`, visible: true, locked: false, prints: true }] }))}
      >
        <Icon name="plus" size={15} /> Add layer
      </button>
    </div>
  );
}
