/** The part of the library that a person has filled: pieces of track they have kept. */
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import type { Item } from '@/core/document/make';
import type { TrackDocument } from '@/core/document/types';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { NameField } from '@/ui/NameField';
import { say } from '@/ui/messages';
import { explain } from '@/ui/tips';
import { runCommand, useCommand } from '../commands/table';
import { dropPart, keepPart, sizeOf, useParts } from '../state/parts';
import { get, set, useUnit } from '../state/store';
import { switchTool } from '../tools';
import { FloatingMenu, type MenuEntry } from '../ui/Menu';
import { ItemPicture, Tile } from './tiles';

/** Opens the library where the kept parts are. */
export function showOwnParts(): void {
  set({ side: 'library' });
  requestAnimationFrame(() => {
    const section = document.querySelector<HTMLDetailsElement>('.own-parts');
    if (section) section.open = true;
    section?.scrollIntoView({ block: 'start' });
  });
}

async function remove(part: TrackDocument): Promise<void> {
  if (get().item?.kind === part.id) switchTool('select');
  if (await dropPart(part.id)) say(`“${part.title}” is no longer in My parts. Tracks that use it keep it.`, 'plain', { label: 'Put back', run: () => void keepPart(part) });
}

const OwnTile = memo(function OwnTile({ part, on }: { part: TrackDocument; on: boolean }) {
  const unit = useUnit();
  const item = useMemo<Item>(() => ({ type: 'own', kind: part.id, part }), [part]);
  const [renaming, setRenaming] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const openMenu = () => {
    const box = more.current!.getBoundingClientRect();
    setMenu({ x: box.left, y: box.bottom + 2 });
  };
  const entries: MenuEntry[] = [
    { label: 'Rename', icon: 'text', run: () => setRenaming(true) },
    { label: 'Delete', icon: 'trash', run: () => void remove(part) },
  ];
  if (renaming) {
    return (
      <div className="tile">
        <ItemPicture item={item} />
        <NameField
          label="Name of the part" name={part.title} maxLength={60} onDone={() => setRenaming(false)}
          onRename={(title) => keepPart({ ...part, title, updatedAt: new Date().toISOString() })}
        />
      </div>
    );
  }
  return (
    <div className="own" onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}>
      <Tile item={item} about={`${part.title}, ${sizeOf(part, unit)}`} on={on} />
      <IconButton ref={more} icon="more" size={16} label={`More for ${part.title}`} aria-haspopup="menu" aria-expanded={menu !== null} tip="right" onClick={menu ? closeMenu : openMenu} />
      {menu && <FloatingMenu x={menu.x} y={menu.y} label={part.title} entries={entries} onClose={closeMenu} button={more} />}
    </div>
  );
});

/** `shown` are the parts that fit the search, and `armed` is the one that the next click puts down. */
export function OwnParts({ shown, armed, searching }: { shown: readonly TrackDocument[]; armed: string | null; searching: boolean }) {
  const none = useParts((s) => s.list.length === 0);
  const { enabled } = useCommand('keepPart');
  return (
    <details open={!none} className="section own-parts">
      <summary>My parts</summary>
      {none && <p className="note">Keep a piece of track here, and use it again in every track. Select it on the board first.</p>}
      <div className="tiles">
        {shown.map((p) => <OwnTile key={p.id} part={p} on={armed === p.id} />)}
        {!searching && (
          <button type="button" className="tile tile-tool" disabled={!enabled} {...explain(enabled ? 'Keep what is selected as a part' : 'Select something on the board first')} onClick={() => runCommand('keepPart')}>
            <Icon name="plus" size={26} /><span>Save selection</span>
          </button>
        )}
      </div>
    </details>
  );
}
