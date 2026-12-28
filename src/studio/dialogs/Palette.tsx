/** Finds any command or part by its name. */
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { CATALOG } from '@/core/components/catalog';
import { type Item, SPAN_NAME, itemName } from '@/core/document/make';
import { MARKER_PRESETS, PROP_PRESETS } from '@/core/document/presets';
import type { MarkerKind, PropKind, SpanKind } from '@/core/document/types';
import { Icon, type IconName } from '@/ui/Icon';
import { showKeys } from '../commands/keys';
import { COMMANDS, type CommandId, commandOf, isEnabled, labelOf, runCommand } from '../commands/table';
import { useParts } from '../state/parts';
import { switchTool } from '../tools';
import { arm } from '../tools/place';
import { Dialog, closeDialog } from '../ui/Dialog';

interface Entry {
  readonly key: string;
  readonly label: string;
  readonly group: string;
  readonly icon?: IconName;
  readonly keys?: string;
  readonly enabled: boolean;
  readonly run: () => void;
}

function entries(): Entry[] {
  const commands = (Object.keys(COMMANDS) as CommandId[]).filter((id) => id !== 'palette' && id !== 'pasteHere').map((id): Entry => ({
    key: id, label: labelOf(id).replace('…', ''), group: commandOf(id).group, icon: commandOf(id).icon, keys: commandOf(id).keys?.[0], enabled: isEnabled(id), run: () => runCommand(id),
  }));
  const items: Item[] = [
    ...useParts.getState().list.map((part): Item => ({ type: 'own', kind: part.id, part })),
    ...CATALOG.map((c): Item => ({ type: 'component', kind: c.kind })), ...(Object.keys(MARKER_PRESETS) as MarkerKind[]).map((kind): Item => ({ type: 'marker', kind })),
    ...(Object.keys(SPAN_NAME) as SpanKind[]).map((kind): Item => ({ type: 'span', kind })), ...(Object.keys(PROP_PRESETS) as PropKind[]).map((kind): Item => ({ type: 'prop', kind })),
  ];
  return [...commands, ...items.map((item): Entry => ({
    key: `${item.type} ${item.kind}`, label: itemName(item), group: item.type === 'own' ? 'My parts' : 'Library', icon: 'plus', enabled: true, run: () => { switchTool('select'); arm(item); },
  }))];
}

/** Words may come in any order. A label that starts with the text comes first. */
function matches(all: readonly Entry[], text: string): Entry[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const start = words.join(' ');
  return all
    .filter((e) => words.every((w) => `${e.label} ${e.group}`.toLowerCase().includes(w)))
    .sort((a, b) => Number(b.enabled) - Number(a.enabled) || (start ? Number(b.label.toLowerCase().startsWith(start)) - Number(a.label.toLowerCase().startsWith(start)) : 0));
}

export function Palette() {
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const all = useMemo(entries, []);
  const found = matches(all, text);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [at, text]);
  const go = (e: Entry | undefined) => {
    if (!e?.enabled) return;
    // Closed first, because the command may open a window of its own.
    closeDialog();
    e.run();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % Math.max(found.length, 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(found[at]);
    }
  };
  return (
    <Dialog title="Search commands" plain size="small">
      <div className="palette" onKeyDown={onKeyDown}>
        <label className="search">
          <Icon name="search" />
          <input
            type="text" data-first role="combobox" aria-expanded aria-controls="palette-list" aria-activedescendant={found[at] ? `palette-${at}` : undefined} aria-label="Search commands and parts"
            placeholder="Search commands and parts" autoComplete="off" value={text} onChange={(e) => { setText(e.target.value); setAt(0); }}
          />
        </label>
        <ul ref={list} id="palette-list" role="listbox" aria-label="Results">
          {found.map((e, i) => (
            <li key={e.key} id={`palette-${i}`} role="option" aria-selected={i === at} aria-disabled={!e.enabled} onPointerMove={() => setAt(i)} onClick={() => go(e)}>
              <span className="menu-mark">{e.icon && <Icon name={e.icon} size={16} />}</span><span className="menu-label">{e.label}</span><small>{e.group}</small>{e.keys && <kbd>{showKeys(e.keys)}</kbd>}
            </li>
          ))}
          {found.length === 0 && <li className="empty">Nothing is called “{text}”</li>}
        </ul>
      </div>
    </Dialog>
  );
}
