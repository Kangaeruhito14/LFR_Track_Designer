/** The studio: puts the panels around the board and starts everything that runs in the background. */
import { type KeyboardEvent, type ReactNode, useEffect } from 'react';
import { IconButton } from '@/ui/Button';
import { Confirm } from '@/ui/Confirm';
import { Toasts } from '@/ui/Toasts';
import { startTips } from '@/ui/tips';
import { Canvas } from './canvas/Canvas';
import { startClipboard } from './commands/clipboard';
import { takeFile } from './commands/files';
import { isTyping } from './commands/keys';
import { startShortcuts } from './commands/shortcuts';
import { Board } from './dialogs/Board';
import { Export } from './dialogs/Export';
import { Import } from './dialogs/Import';
import { KeepPart } from './dialogs/KeepPart';
import { New } from './dialogs/New';
import { Palette } from './dialogs/Palette';
import { Print } from './dialogs/Print';
import { Rules } from './dialogs/Rules';
import { Share } from './dialogs/Share';
import { Shortcuts } from './dialogs/Shortcuts';
import { Versions } from './dialogs/Versions';
import { Checks } from './panels/Checks';
import { ContextMenu } from './panels/ContextMenu';
import { Drive } from './panels/Drive';
import { Layers } from './panels/Layers';
import { Library } from './panels/Library';
import { OptionsBar } from './panels/OptionsBar';
import { Properties } from './panels/Properties';
import { StatusBar } from './panels/StatusBar';
import { ToolStrip } from './panels/ToolStrip';
import { SaveNotice, TopBar } from './panels/TopBar';
import { startAnalysis } from './state/analysis';
import { startAutosave } from './state/autosave';
import { useCheckState } from './state/checks';
import { startDriveWatch } from './state/drive';
import { startLayout } from './state/layout';
import { startParts } from './state/parts';
import { start } from './state/start';
import { type DialogId, type PanelTab, type SideTab, set, useStudio } from './state/store';
import { Crash } from './ui/Crash';
import '@/ui/ui.css';
import './studio.css';

const SIDES: readonly { readonly id: SideTab; readonly name: string; readonly body: () => ReactNode }[] = [
  { id: 'library', name: 'Library', body: Library }, { id: 'layers', name: 'Layers', body: Layers },
];
const PANELS: readonly { readonly id: PanelTab; readonly name: string; readonly body: () => ReactNode }[] = [
  { id: 'properties', name: 'Properties', body: Properties }, { id: 'checks', name: 'Checks', body: Checks }, { id: 'drive', name: 'Drive', body: Drive },
];
const DIALOGS: Readonly<Record<DialogId, () => ReactNode>> = {
  new: New, export: Export, print: Print, share: Share, versions: Versions, shortcuts: Shortcuts, palette: Palette, import: Import, rules: Rules, board: Board, part: KeepPart,
};

/** The names on top of a side panel. Left and right go from one to the next. */
function Tabs<T extends string>({ label, tabs, open, onOpen, mark }: { label: string; tabs: readonly { readonly id: T; readonly name: string }[]; open: T; onOpen: (id: T) => void; mark?: (id: T) => ReactNode }) {
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = (tabs.findIndex((t) => t.id === open) + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    onOpen(tabs[next].id);
    e.currentTarget.querySelectorAll('button')[next].focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={t.id === open} tabIndex={t.id === open ? 0 : -1} onClick={() => onOpen(t.id)}>{t.name}{mark?.(t.id)}</button>)}
    </div>
  );
}

function Side() {
  const open = useStudio((s) => s.side);
  const shown = SIDES.find((t) => t.id === open);
  if (!shown) return null;
  return (
    <aside className="side" aria-label={shown.name}>
      <header className="panel-head">
        <Tabs label="Left panel" tabs={SIDES} open={shown.id} onOpen={(side) => set({ side })} />
        <IconButton icon="close" size={15} label="Close the panel" onClick={() => set({ side: null })} />
      </header>
      <div className="panel-body"><shown.body /></div>
    </aside>
  );
}

function Panel() {
  const open = useStudio((s) => s.panel);
  const { tone } = useCheckState();
  const shown = PANELS.find((t) => t.id === open);
  if (!shown) return null;
  const mark = (id: PanelTab) => id === 'checks' && (tone === 'bad' || tone === 'warn') && <span className={`dot dot-${tone}`} aria-hidden="true" />;
  return (
    <aside className="panel" aria-label={shown.name}>
      <header className="panel-head">
        <Tabs label="Right panel" tabs={PANELS} open={shown.id} onOpen={(panel) => set({ panel })} mark={mark} />
        <IconButton icon="close" size={15} label="Close the panel" tip="left" onClick={() => set({ panel: null })} />
      </header>
      <div className="panel-body" key={shown.id}><shown.body /></div>
    </aside>
  );
}

function OpenDialog() {
  const id = useStudio((s) => s.dialog);
  if (!id) return null;
  const Body = DIALOGS[id];
  return <Body key={id} />;
}

/** A button takes the focus away from the board only when it is reached with the keyboard. */
function keepFocus(event: React.MouseEvent): void {
  const target = event.target as HTMLElement;
  if (!target.closest('button') || target.closest('dialog')) return;
  // What is still being typed counts before the button does.
  if (isTyping(document.activeElement)) (document.activeElement as HTMLElement).blur();
  event.preventDefault();
}

function Window() {
  const phase = useStudio((s) => s.phase);
  const hasPanel = useStudio((s) => s.panel !== null);
  const title = useStudio((s) => s.history.present.title);
  useEffect(() => {
    const stops = [
      startLayout(), startAutosave(), startAnalysis(), startDriveWatch(), startShortcuts(), startParts(), startTips(),
      startClipboard({ isBusy: (e) => isTyping(e.target) || document.querySelector('dialog[open]') !== null, onFiles: (files) => { if (files[0]) void takeFile(files[0], true); } }),
    ];
    void start();
    return () => stops.forEach((stop) => stop());
  }, []);
  useEffect(() => { document.title = `${title} · TrackForge`; }, [title]);
  return (
    <div className="app studio" data-phase={phase} onMouseDown={keepFocus}>
      <TopBar />
      <SaveNotice />
      <div className="work">
        <ToolStrip />
        <Side />
        <main className="stage">
          <Canvas />
          <OptionsBar />
          {!hasPanel && <IconButton className="panel-open" icon="sidebar" label="Show the panel" tip="left" onClick={() => set({ panel: 'properties' })} />}
        </main>
        <Panel />
      </div>
      <StatusBar />
      <ContextMenu />
      <OpenDialog />
      <Confirm />
      <Toasts />
    </div>
  );
}

/** `children` is what the page shows until this has loaded. */
export function Studio(_: { children?: ReactNode }) {
  return <Crash><Window /></Crash>;
}
