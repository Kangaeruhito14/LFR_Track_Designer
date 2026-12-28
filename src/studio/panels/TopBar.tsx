/** Menus, the name and state of the track, and what people come for at the end: check, drive, share, print. */
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { SITE } from '@/config/site';
import { Button, IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Mark } from '@/ui/Mark';
import { explain } from '@/ui/tips';
import { downloadTrack } from '../commands/files';
import { runCommand, useCommand } from '../commands/table';
import { showKeys } from '../commands/keys';
import { keepAsCopy, reload, saveNow } from '../state/autosave';
import { edit, set, useDoc, useStudio } from '../state/store';
import { useCheckState } from '../state/checks';
import { TextField } from '../ui/controls';
import { type MenuEntry, MenuList } from '../ui/Menu';

export const MENUS: readonly { readonly name: string; readonly entries: readonly MenuEntry[] }[] = [
  { name: 'File', entries: ['new', 'open', 'tracks', '-', 'saveVersion', 'versions', '-', 'addPicture', 'addPhoto', '-', 'download', 'share', 'export', 'print'] },
  { name: 'Edit', entries: ['undo', 'redo', '-', 'cut', 'copy', 'paste', 'duplicate', 'delete', '-', 'keepPart', '-', 'selectAll', 'selectSame', 'deselect'] },
  {
    name: 'View',
    entries: [
      'zoomIn', 'zoomOut', 'zoomFit', 'zoomSelection', 'zoomTrue', '-', 'showGrid', 'snapToGrid', 'snapToThings', 'showRulers', 'clearGuides', '-', 'showRoute', 'showFindings', '-',
      'library', 'layers', 'panels', '-', 'themeSystem', 'themeLight', 'themeDark',
    ],
  },
  {
    name: 'Arrange',
    entries: ['group', 'ungroup', '-', 'front', 'forward', 'backward', 'back', '-', 'turnRight', 'turnLeft', 'turnSlightly', 'flipX', 'flipY', '-', 'spreadX', 'spreadY', '-', 'lock', 'hide', 'showAll'],
  },
  { name: 'Track', entries: ['board', 'centre', '-', 'join', 'close', 'reverse', 'round', 'split', 'convert', '-', 'checks', 'rules', 'drive'] },
  { name: 'Help', entries: ['guide', 'rulebooks', 'shortcuts', 'palette', '-', 'privacy'] },
];

function MenuBar() {
  const [open, setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const buttons = () => [...(ref.current?.querySelectorAll<HTMLButtonElement>('[data-menu]') ?? [])];
  const close = () => setOpen(null);

  useEffect(() => {
    if (open === null) return;
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null); };
    addEventListener('pointerdown', outside, true);
    return () => removeEventListener('pointerdown', outside, true);
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open !== null) {
      e.stopPropagation();
      buttons()[open]?.focus();
      close();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const list = buttons();
      const at = open ?? list.indexOf(document.activeElement as HTMLButtonElement);
      const next = (at + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length;
      e.preventDefault();
      if (open === null) list[next]?.focus();
      else setOpen(next);
    } else if (e.key === 'ArrowDown' && open === null) {
      const at = buttons().indexOf(document.activeElement as HTMLButtonElement);
      if (at >= 0) {
        e.preventDefault();
        setOpen(at);
      }
    }
  };
  return (
    <div ref={ref} className="menu-bar" role="menubar" aria-label="Menus" onKeyDown={onKeyDown}>
      {MENUS.map((m, i) => (
        <div key={m.name} className="menu-slot">
          <button
            type="button" data-menu role="menuitem" aria-haspopup="menu" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}
            onPointerEnter={() => { if (open !== null) setOpen(i); }}
          >
            {m.name}
          </button>
          {open === i && <MenuList entries={m.entries} onDone={(byKey) => { if (byKey) buttons()[i]?.focus(); close(); }} label={m.name} focusFirst />}
        </div>
      ))}
    </div>
  );
}

const SAVE_TEXT = {
  new: 'Not saved yet', saved: 'Saved on this device', waiting: 'Saving…', saving: 'Saving…', failed: 'Not saved', conflict: 'Changed in another tab', off: 'Cannot be saved here',
} as const;

function Title() {
  const title = useDoc().title;
  const { state } = useStudio((s) => s.save);
  const bad = state === 'failed' || state === 'conflict' || state === 'off';
  return (
    <div className="track-name">
      <TextField
        bare label="Name of the track" name="title" value={title} maxLength={120}
        onChange={(v) => { if (v.trim()) edit('Rename track', (doc) => ({ ...doc, title: v.trim() }), { merge: 'title' }); }}
      />
      <span className={`save-state${bad ? ' is-bad' : ''}`} role="status" {...explain(state === 'new' ? 'Your first change saves it in this browser' : undefined)}>{SAVE_TEXT[state]}</span>
    </div>
  );
}

function CheckChip() {
  const { tone, text } = useCheckState();
  // A narrow window has only room for the sign, so the words are also the name of the button.
  return (
    <button
      type="button" className={`chip chip-${tone}`} aria-label={text} {...explain('Show the checks')}
      onClick={() => set((s) => ({ panel: s.panel === 'checks' ? 'properties' : 'checks' }))}
    >
      <Icon name={tone === 'good' ? 'check' : tone === 'bad' ? 'error' : tone === 'warn' ? 'warning' : 'clock'} size={16} /><span>{text}</span>
    </button>
  );
}

function History() {
  const undo = useCommand('undo');
  const redo = useCommand('redo');
  return (
    <span className="top-group">
      <IconButton icon="undo" label={undo.label} keys={showKeys('mod+z')} disabled={!undo.enabled} onClick={() => runCommand('undo')} />
      <IconButton icon="redo" label={redo.label} keys={showKeys('mod+shift+z')} disabled={!redo.enabled} onClick={() => runCommand('redo')} />
    </span>
  );
}

export function TopBar() {
  return (
    <header className="top">
      <a className="home" href="/" aria-label={`${SITE.name}, home page`}><Mark /><span>{SITE.name}</span></a>
      <MenuBar />
      <Title />
      <History />
      <CheckChip />
      <Button className="top-drive" icon="play" tone="go" onClick={() => runCommand('drive')} {...explain('Send a robot round the track', 'below', 'D')}>Test drive</Button>
      <span className="top-group top-output">
        <Button onClick={() => runCommand('share')}>Share</Button>
        <Button onClick={() => runCommand('export')}>Export</Button>
        <Button tone="primary" icon="print" onClick={() => runCommand('print')}>Print</Button>
      </span>
      <IconButton className="top-more" icon="menu" label="All commands" onClick={() => runCommand('palette')} />
    </header>
  );
}

/** Stands under the top bar when the track cannot be saved, until the person has decided what to do. */
export function SaveNotice() {
  const save = useStudio((s) => s.save);
  if (save.state === 'conflict') {
    return (
      <div className="notice" role="alert">
        <Icon name="warning" />
        <p>This track was changed in another tab. Nothing here is saved until you choose.</p>
        <Button small onClick={() => void reload()}>Show the other one</Button>
        <Button small onClick={keepAsCopy}>Keep this one as a copy</Button>
      </div>
    );
  }
  if (save.state !== 'failed' && save.state !== 'off') return null;
  return (
    <div className="notice" role="alert">
      <Icon name="warning" />
      <p>{save.message}</p>
      {save.state === 'failed' && <Button small onClick={() => { set({ save: { state: 'waiting' } }); void saveNow(); }}>Try again</Button>}
      <Button small icon="download" onClick={downloadTrack}>Download the track</Button>
    </div>
  );
}
