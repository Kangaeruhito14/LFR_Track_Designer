/**
 * Everything the studio knows, in one place.
 *
 * The document has a history. While something is dragged, a draft is shown in its place, and only the
 * end of the drag becomes a step that can be undone. Panels and tools read from here and change
 * things through the functions below, or through the modules in `commands/`.
 */
import { create } from 'zustand';
import { createDocument } from '@/core/document/create';
import { type IdSet, withGroups } from '@/core/document/edit';
import { type History, commit, redo, startHistory, undo } from '@/core/document/history';
import type { Id, MarkerKind, PropKind, SpanKind, TrackDocument } from '@/core/document/types';
import type { AlignGuide, SnapKind } from '@/core/editing/snap';
import type * as B from '@/core/geometry/bounds';
import type { Vec } from '@/core/geometry/vec';
import { isNarrow, isPhone } from '@/platform/screen';
import { type Settings, DEFAULT_SETTINGS, saveSettings } from '@/storage/settings';
import { type Size, type View, fit, zoomAt } from '../canvas/view';

export type ToolId = 'select' | 'points' | 'pen' | 'place' | 'connect' | 'area' | 'text' | 'measure' | 'calibrate' | 'hand';
export type SideTab = 'library' | 'layers';
export type PanelTab = 'properties' | 'checks' | 'drive';
export type DialogId = 'new' | 'export' | 'print' | 'share' | 'versions' | 'shortcuts' | 'palette' | 'import' | 'rules' | 'board';

/** What the next click on the board puts down. */
export type Item =
  | { readonly type: 'component'; readonly kind: string }
  | { readonly type: 'marker'; readonly kind: MarkerKind }
  | { readonly type: 'span'; readonly kind: SpanKind }
  | { readonly type: 'prop'; readonly kind: PropKind };

/** Temporary marks on top of the track: where the pointer snaps, what is being measured. */
export interface Overlay {
  readonly guides?: readonly AlignGuide[];
  readonly snap?: { readonly point: Vec; readonly kind: SnapKind };
  readonly box?: B.Bounds;
  readonly readout?: { readonly at: Vec; readonly lines: readonly string[] };
  /** Distances to draw as measured lines. */
  readonly rays?: readonly { readonly a: Vec; readonly b: Vec }[];
  /** The place under the pointer cannot take what is being placed. */
  readonly refused?: string;
}

export interface PenOptions {
  readonly mode: 'straight' | 'arc';
}

export type SaveState =
  /** 'new': nothing is stored, because nothing has been changed yet. */
  | { readonly state: 'new' | 'saved' | 'waiting' | 'saving' }
  | { readonly state: 'failed'; readonly message: string }
  | { readonly state: 'conflict' }
  /** This browser cannot store tracks at all, for example in some private windows. */
  | { readonly state: 'off'; readonly message: string };

export interface Toast {
  readonly id: number;
  readonly text: string;
  readonly tone: 'plain' | 'good' | 'bad';
  readonly action?: { readonly label: string; readonly run: () => void };
}

export interface ContextMenu {
  readonly x: number;
  readonly y: number;
}

export interface StudioState {
  readonly phase: 'loading' | 'ready';
  readonly history: History<TrackDocument>;
  readonly draft: TrackDocument | null;
  readonly selection: IdSet;
  /** Chosen points of the one selected line. */
  readonly nodes: ReadonlySet<string>;
  readonly tool: ToolId;
  readonly item: Item | null;
  readonly pen: PenOptions;
  readonly view: View;
  readonly size: Size;
  readonly pointer: Vec | null;
  readonly hovered: Id | null;
  readonly overlay: Overlay;
  readonly side: SideTab | null;
  readonly panel: PanelTab | null;
  readonly dialog: DialogId | null;
  readonly menu: ContextMenu | null;
  readonly settings: Settings;
  readonly save: SaveState;
  readonly toasts: readonly Toast[];
  /** Finding that is pointed out on the board. */
  readonly finding: string | null;
}

export const NO_OVERLAY: Overlay = {};
const NONE: IdSet = new Set();

export const useStudio = create<StudioState>(() => ({
  phase: 'loading',
  history: startHistory(createDocument()),
  draft: null,
  selection: NONE,
  nodes: NONE,
  tool: 'select',
  item: null,
  pen: { mode: 'straight' },
  view: { x: 0, y: 0, scale: 0.4 },
  size: { w: 0, h: 0 },
  pointer: null,
  hovered: null,
  overlay: NO_OVERLAY,
  side: isPhone() ? null : 'library',
  panel: isNarrow() ? null : 'properties',
  dialog: null,
  menu: null,
  settings: DEFAULT_SETTINGS,
  save: { state: 'new' },
  toasts: [],
  finding: null,
}));

export const get = useStudio.getState;
export const set = useStudio.setState;

// ── The document ──────────────────────────────────────────────────────────

/** What is on the screen: the draft during a drag, the document otherwise. */
export const shownDoc = (s: StudioState): TrackDocument => s.draft ?? s.history.present;
export const useDoc = (): TrackDocument => useStudio(shownDoc);
/** The document without a drag that is still going on. */
export const currentDoc = (): TrackDocument => get().history.present;

const kept = (ids: IdSet, doc: TrackDocument): IdSet => {
  if (ids.size === 0) return ids;
  const known = new Set(doc.elements.map((e) => e.id));
  return [...ids].every((id) => known.has(id)) ? ids : new Set([...ids].filter((id) => known.has(id)));
};

export interface EditOptions {
  /** Changes with the same key that follow each other are undone together. */
  readonly merge?: string;
  readonly select?: Iterable<Id>;
  readonly nodes?: Iterable<string>;
}

/** Makes one step that can be undone. Returns false when nothing changed. */
export function edit(label: string, change: TrackDocument | ((doc: TrackDocument) => TrackDocument), options: EditOptions = {}): boolean {
  const before = currentDoc();
  const next = typeof change === 'function' ? change(before) : change;
  set((s) => ({
    history: commit(s.history, next, label, options.merge),
    draft: null,
    selection: options.select ? new Set(options.select) : kept(s.selection, next),
    ...(options.nodes ? { nodes: new Set(options.nodes) } : options.select ? { nodes: NONE } : {}),
  }));
  return next !== before;
}

export const showDraft = (draft: TrackDocument | null): void => set({ draft });

/** Loads another document and forgets the history. */
export function openDoc(doc: TrackDocument): void {
  set({ phase: 'ready', history: startHistory(doc), draft: null, selection: NONE, nodes: NONE, overlay: NO_OVERLAY, finding: null, tool: 'select', item: null });
  zoomToFit();
}

function travel(step: typeof undo): void {
  set((s) => {
    const history = step(s.history);
    const selection = kept(s.selection, history.present);
    return { history, draft: null, selection, overlay: NO_OVERLAY, nodes: selection.size === 1 ? s.nodes : NONE };
  });
}
export const undoEdit = (): void => travel(undo);
export const redoEdit = (): void => travel(redo);

// ── Selection ─────────────────────────────────────────────────────────────

/** Selects elements together with their groups. */
export function select(ids: Iterable<Id>): void {
  set({ selection: withGroups(currentDoc(), ids), nodes: NONE });
}

export function toggle(ids: Iterable<Id>): void {
  const group = withGroups(currentDoc(), ids);
  const next = new Set(get().selection);
  const add = [...group].some((id) => !next.has(id));
  for (const id of group) if (add) next.add(id); else next.delete(id);
  set({ selection: next, nodes: NONE });
}

/** The one selected element, or null. */
export const onlySelected = (s: StudioState) =>
  s.selection.size === 1 ? shownDoc(s).elements.find((e) => s.selection.has(e.id)) ?? null : null;

// ── View ──────────────────────────────────────────────────────────────────

const PADDING = 56;

export function zoomTo(box: B.Bounds, padding = PADDING): void {
  const { size } = get();
  if (size.w > 0) set({ view: fit(box, size, Math.min(padding, size.w / 8, size.h / 8)) });
}
export function zoomToFit(): void {
  const { board } = currentDoc();
  zoomTo({ minX: 0, minY: 0, maxX: board.widthMm, maxY: board.heightMm });
}
export function zoomBy(factor: number, at?: Vec): void {
  set((s) => ({ view: zoomAt(s.view, at ?? { x: s.size.w / 2, y: s.size.h / 2 }, factor) }));
}
export const pan = (dx: number, dy: number): void => set((s) => ({ view: { ...s.view, x: s.view.x + dx, y: s.view.y + dy } }));

// ── Settings and messages ─────────────────────────────────────────────────

export function changeSettings(change: Partial<Settings>): void {
  const settings = { ...get().settings, ...change };
  set({ settings });
  saveSettings(settings);
  if (change.theme) dispatchEvent(new Event('trackforge:theme'));
}

let toastId = 0;
export function say(text: string, tone: Toast['tone'] = 'plain', action?: Toast['action']): void {
  const id = ++toastId;
  set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text).slice(-2), { id, text, tone, action }] }));
  setTimeout(() => dismiss(id), action || tone === 'bad' ? 9000 : 4500);
}
export const dismiss = (id: number): void => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));

export const openDialog = (dialog: DialogId | null): void => set({ dialog, menu: null });
