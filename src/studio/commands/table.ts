/**
 * Everything the studio can do, by name. The menus, the shortcuts, the context menu and the command
 * search all read this table, so a command added here can be used in all of them.
 */
import { alignElements, centreContent, distributeElements, groupElements, reorderElements, ungroupElements } from '@/core/document/edit';
import { boundsOf } from '@/core/document/bounds';
import type { IconName } from '@/ui/Icon';
import type { ToolId } from '../state/store';
import {
  type StudioState, changeSettings, currentDoc, edit, get, openDialog, redoEdit, selectOnly, set, undoEdit, useStudio, zoomBy, zoomTo, zoomToFit,
} from '../state/store';
import { TRUE_SIZE } from '../canvas/view';
import { TOOLS, switchTool } from '../tools';
import { toWorld } from '../canvas/view';
import { backOut, canFlip, chosen, flip, hideSelection, looseChosen, removeSelection, sameKind, selectAll, showEverything, toggleLock, turnBy } from './arrange';
import { copySelection, cutSelection, duplicate, hasCopied, pasteKept } from './clipboard';
import { choosePicture, downloadTrack, openFile, saveVersion } from './files';
import {
  closeSelected, convertSelected, joinSelected, lineCount, openLineCount, reverseSelected, roundSelected, splitAtPoint,
} from './lines';
import { runDrive } from '../state/drive';

export interface Command {
  readonly label: string | ((s: StudioState) => string);
  readonly group: string;
  readonly icon?: IconName;
  /** The first one is shown. */
  readonly keys?: readonly string[];
  readonly enabled?: (s: StudioState) => boolean;
  readonly checked?: (s: StudioState) => boolean;
  readonly run: () => void;
}

const some = (s: StudioState): boolean => s.selection.size > 0;
const many = (s: StudioState): boolean => s.selection.size > 1;
const loose = (n: number) => (s: StudioState): boolean => looseChosen(s) >= n;
const goto = (href: string) => () => { location.href = href; };
const newTab = (href: string) => () => { window.open(href, '_blank', 'noopener,noreferrer'); };

const toolCommand = (id: ToolId): Command => ({
  label: TOOLS[id].name, group: 'Tools', icon: TOOLS[id].icon, keys: TOOLS[id].key ? [TOOLS[id].key.toLowerCase()] : undefined,
  checked: (s) => s.tool === id, run: () => switchTool(id),
});

const align = (how: Parameters<typeof alignElements>[2], label: string, icon: IconName): Command => ({
  label, group: 'Arrange', icon, enabled: loose(1), run: () => { edit('Align', alignElements(currentDoc(), get().selection, how)); },
});
const order = (move: Parameters<typeof reorderElements>[2], label: string, keys: string): Command => ({
  label, group: 'Arrange', keys: [keys], enabled: some, run: () => { edit('Change order', reorderElements(currentDoc(), get().selection, move)); },
});
const theme = (value: 'system' | 'light' | 'dark', label: string, icon: IconName): Command => ({
  label, group: 'View', icon, checked: (s) => s.settings.theme === value, run: () => changeSettings({ theme: value }),
});
type Flag = 'showGrid' | 'snapToGrid' | 'snapToThings' | 'showRulers' | 'showRoute' | 'showFindings';
const setting = (key: Flag, label: string, icon: IconName, keys?: string): Command => ({
  label, group: 'View', icon, keys: keys ? [keys] : undefined, checked: (s) => s.settings[key], run: () => changeSettings({ [key]: !get().settings[key] }),
});

export const COMMANDS = {
  // ── File ──
  new: { label: 'New track…', group: 'File', icon: 'file', run: () => openDialog('new') },
  open: { label: 'Open or import file…', group: 'File', icon: 'open', keys: ['mod+o'], run: () => void openFile() },
  tracks: { label: 'My tracks', group: 'File', icon: 'library', run: goto('/tracks/') },
  saveVersion: { label: 'Save a version', group: 'File', icon: 'clock', keys: ['mod+s'], run: () => void saveVersion() },
  versions: { label: 'Versions…', group: 'File', run: () => openDialog('versions') },
  download: { label: 'Download track file', group: 'File', icon: 'download', run: downloadTrack },
  share: { label: 'Share as a link…', group: 'File', icon: 'link', run: () => openDialog('share') },
  export: { label: 'Export…', group: 'File', icon: 'external', keys: ['mod+e'], run: () => openDialog('export') },
  print: { label: 'Print…', group: 'File', icon: 'print', keys: ['mod+p'], run: () => openDialog('print') },
  addPicture: { label: 'Add logo or picture…', group: 'File', icon: 'image', run: () => void choosePicture('print') },
  addPhoto: { label: 'Add photo to trace…', group: 'File', icon: 'image', run: () => void choosePicture('trace') },

  // ── Edit ──
  undo: {
    label: (s) => (s.history.past.length > 0 ? `Undo ${s.history.past[s.history.past.length - 1].label.toLowerCase()}` : 'Undo'), group: 'Edit', icon: 'undo', keys: ['mod+z'],
    enabled: (s) => s.history.past.length > 0, run: undoEdit,
  },
  redo: {
    label: (s) => (s.history.future.length > 0 ? `Redo ${s.history.future[0].label.toLowerCase()}` : 'Redo'), group: 'Edit', icon: 'redo', keys: ['mod+shift+z', 'mod+y'],
    enabled: (s) => s.history.future.length > 0, run: redoEdit,
  },
  cut: { label: 'Cut', group: 'Edit', icon: 'scissors', keys: ['mod+x'], enabled: some, run: () => void cutSelection() },
  copy: { label: 'Copy', group: 'Edit', icon: 'copy', keys: ['mod+c'], enabled: some, run: () => void copySelection() },
  paste: { label: 'Paste', group: 'Edit', keys: ['mod+v'], enabled: hasCopied, run: () => pasteKept() },
  pasteHere: {
    label: 'Paste here', group: 'Edit', enabled: hasCopied,
    run: () => { const { menu, view } = get(); pasteKept(menu ? toWorld(view, menu) : undefined); },
  },
  duplicate: { label: 'Duplicate', group: 'Edit', keys: ['mod+d'], enabled: some, run: duplicate },
  keepPart: { label: 'Save to My parts…', group: 'Edit', icon: 'library', enabled: some, run: () => openDialog('part') },
  delete: { label: 'Delete', group: 'Edit', icon: 'trash', keys: ['delete', 'backspace'], enabled: some, run: removeSelection },
  selectAll: { label: 'Select all', group: 'Edit', keys: ['mod+a'], enabled: (s) => s.history.present.elements.length > 0, run: selectAll },
  selectSame: { label: 'Select all of this kind', group: 'Edit', enabled: (s) => sameKind(s).length > s.selection.size, run: () => selectOnly(sameKind()) },
  deselect: { label: 'Deselect', group: 'Edit', keys: ['escape'], enabled: (s) => some(s) || s.tool !== 'select', run: backOut },

  // ── View ──
  zoomIn: { label: 'Zoom in', group: 'View', icon: 'plus', keys: ['+', '='], run: () => zoomBy(1.25) },
  zoomOut: { label: 'Zoom out', group: 'View', icon: 'minus', keys: ['-'], run: () => zoomBy(0.8) },
  zoomFit: { label: 'Show the whole board', group: 'View', icon: 'board', keys: ['shift+1'], run: zoomToFit },
  zoomSelection: { label: 'Zoom to selection', group: 'View', icon: 'target', keys: ['shift+2'], enabled: some, run: () => zoomTo(boundsOf(currentDoc(), get().selection)) },
  zoomTrue: { label: 'About true size', group: 'View', keys: ['shift+0'], run: () => zoomBy(TRUE_SIZE / get().view.scale) },
  showGrid: setting('showGrid', 'Grid', 'grid', 'shift+g'),
  snapToGrid: setting('snapToGrid', 'Snap to grid', 'magnet', 'shift+s'),
  snapToThings: setting('snapToThings', 'Snap to lines and guides', 'magnet'),
  showRulers: setting('showRulers', 'Rulers', 'ruler'),
  showRoute: setting('showRoute', 'Route arrows', 'route', 'shift+r'),
  showFindings: setting('showFindings', 'Always show problems', 'warning'),
  clearGuides: {
    label: 'Remove all guides', group: 'View', enabled: (s) => s.history.present.guides.length > 0, run: () => { edit('Remove guides', (doc) => ({ ...doc, guides: [] })); },
  },
  library: { label: 'Library', group: 'View', icon: 'library', checked: (s) => s.side === 'library', run: () => set((s) => ({ side: s.side === 'library' ? null : 'library' })) },
  layers: { label: 'Layers', group: 'View', icon: 'layers', checked: (s) => s.side === 'layers', run: () => set((s) => ({ side: s.side === 'layers' ? null : 'layers' })) },
  panels: {
    label: 'Hide panels', group: 'View', icon: 'sidebar', keys: ['mod+\\'], checked: (s) => s.side === null && s.panel === null,
    run: () => set((s) => (s.side === null && s.panel === null ? { side: 'library', panel: 'properties' } : { side: null, panel: null })),
  },
  themeSystem: theme('system', 'Colours: same as system', 'system'),
  themeLight: theme('light', 'Colours: light', 'sun'),
  themeDark: theme('dark', 'Colours: dark', 'moon'),

  // ── Arrange ──
  group: { label: 'Group', group: 'Arrange', icon: 'group', keys: ['mod+g'], enabled: many, run: () => { edit('Group', groupElements(currentDoc(), get().selection)); } },
  ungroup: {
    label: 'Ungroup', group: 'Arrange', keys: ['mod+shift+g'], enabled: (s) => chosen(s).some((e) => e.groupId), run: () => { edit('Ungroup', ungroupElements(currentDoc(), get().selection)); },
  },
  front: order('front', 'Bring to front', 'mod+]'),
  forward: order('forward', 'Bring forward', ']'),
  backward: order('backward', 'Send backward', '['),
  back: order('back', 'Send to back', 'mod+['),
  turnRight: { label: 'Turn 90° right', group: 'Arrange', icon: 'rotate', keys: ['r'], enabled: loose(1), run: () => turnBy(90) },
  turnLeft: { label: 'Turn 90° left', group: 'Arrange', enabled: loose(1), run: () => turnBy(-90) },
  turnSlightly: { label: 'Turn 15° right', group: 'Arrange', keys: ['shift+r'], enabled: loose(1), run: () => turnBy(15) },
  flipX: { label: 'Mirror left to right', group: 'Arrange', icon: 'flipX', keys: ['shift+h'], enabled: canFlip, run: () => flip('x') },
  flipY: { label: 'Mirror top to bottom', group: 'Arrange', icon: 'flipY', keys: ['shift+v'], enabled: canFlip, run: () => flip('y') },
  alignLeft: align('left', 'Align left', 'alignLeft'),
  alignCentre: align('centre', 'Align centre', 'alignCentre'),
  alignRight: align('right', 'Align right', 'alignRight'),
  alignTop: align('top', 'Align top', 'alignTop'),
  alignMiddle: align('middle', 'Align middle', 'alignMiddle'),
  alignBottom: align('bottom', 'Align bottom', 'alignBottom'),
  spreadX: { label: 'Equal gaps across', group: 'Arrange', icon: 'spreadX', enabled: loose(3), run: () => { edit('Space out', distributeElements(currentDoc(), get().selection, 'x')); } },
  spreadY: { label: 'Equal gaps down', group: 'Arrange', icon: 'spreadY', enabled: loose(3), run: () => { edit('Space out', distributeElements(currentDoc(), get().selection, 'y')); } },
  lock: { label: (s) => (some(s) && chosen(s).every((e) => e.locked) ? 'Unlock' : 'Lock'), group: 'Arrange', icon: 'lock', keys: ['mod+l'], enabled: some, run: toggleLock },
  hide: { label: 'Hide', group: 'Arrange', icon: 'eyeOff', enabled: some, run: hideSelection },
  showAll: { label: 'Show everything hidden', group: 'Arrange', icon: 'eye', enabled: (s) => s.history.present.elements.some((e) => e.hidden), run: showEverything },

  // ── Track ──
  convert: { label: 'Convert to lines', group: 'Track', icon: 'points', enabled: (s) => chosen(s).some((e) => e.type === 'component' && !e.locked), run: convertSelected },
  reverse: { label: 'Reverse direction', group: 'Track', icon: 'reverse', enabled: (s) => lineCount(s) > 0, run: reverseSelected },
  close: { label: 'Close into a lap', group: 'Track', icon: 'loop', enabled: (s) => openLineCount(s) > 0, run: closeSelected },
  join: { label: 'Join two lines', group: 'Track', icon: 'connect', keys: ['mod+j'], enabled: (s) => openLineCount(s) === 2, run: joinSelected },
  split: { label: 'Split at point', group: 'Track', icon: 'scissors', enabled: (s) => s.tool === 'points' && s.nodes.size === 1, run: splitAtPoint },
  round: { label: 'Round all corners', group: 'Track', icon: 'rounded', enabled: (s) => lineCount(s) > 0, run: roundSelected },
  centre: { label: 'Centre track on the board', group: 'Track', icon: 'target', enabled: (s) => s.history.present.elements.length > 0, run: () => { edit('Centre track', centreContent); } },
  board: { label: 'Board size…', group: 'Track', icon: 'board', run: () => openDialog('board') },
  checks: { label: 'Checks', group: 'Track', icon: 'check', keys: ['shift+c'], run: () => set({ panel: 'checks' }) },
  rules: { label: 'Edit rule limits…', group: 'Track', icon: 'book', run: () => openDialog('rules') },
  drive: { label: 'Test drive', group: 'Track', icon: 'play', keys: ['d'], run: () => void runDrive() },

  // ── Tools ──
  toolSelect: toolCommand('select'),
  toolPoints: toolCommand('points'),
  toolPen: toolCommand('pen'),
  toolConnect: toolCommand('connect'),
  toolArea: toolCommand('area'),
  toolText: toolCommand('text'),
  toolMeasure: toolCommand('measure'),
  toolHand: toolCommand('hand'),

  // ── Help ──
  palette: { label: 'Search commands…', group: 'Help', icon: 'search', keys: ['mod+k'], run: () => openDialog('palette') },
  shortcuts: { label: 'Keyboard shortcuts', group: 'Help', icon: 'keyboard', keys: ['?'], run: () => openDialog('shortcuts') },
  guide: { label: 'Guide', group: 'Help', icon: 'book', run: newTab('/guide/') },
  rulebooks: { label: 'Rulebooks', group: 'Help', run: newTab('/rulebooks/') },
  privacy: { label: 'What is stored, and where', group: 'Help', run: newTab('/privacy/') },
} as const satisfies Record<string, Command>;

export type CommandId = keyof typeof COMMANDS;

const table: Readonly<Record<CommandId, Command>> = COMMANDS;

export const commandOf = (id: CommandId): Command => table[id];
export const isEnabled = (id: CommandId, s: StudioState = get()): boolean => table[id].enabled?.(s) ?? true;
export const labelOf = (id: CommandId, s: StudioState = get()): string => {
  const { label } = table[id];
  return typeof label === 'string' ? label : label(s);
};
export function runCommand(id: CommandId): void {
  if (isEnabled(id)) table[id].run();
}
/** For buttons that belong to a command. */
export const useCommand = (id: CommandId): { enabled: boolean; label: string; checked: boolean | undefined } => {
  const enabled = useStudio((s) => isEnabled(id, s));
  const label = useStudio((s) => labelOf(id, s));
  const checked = useStudio((s) => table[id].checked?.(s));
  return { enabled, label, checked };
};
