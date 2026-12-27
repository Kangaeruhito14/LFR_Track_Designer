/** New documents, default layers, and board sizes to start from. */
import { DEFAULT_ROBOT } from '../robot/profile';
import { newId } from './ids';
import { FORMAT, type Layer, SCHEMA_VERSION, type TrackDocument } from './types';

/** Fixed ids, so new elements know where to go without searching by name. */
export const LAYER = { track: 'track', markings: 'markings', props: 'props', notes: 'notes' } as const;

export const DEFAULT_LAYERS: readonly Layer[] = [
  { id: LAYER.track, name: 'Track', visible: true, locked: false, prints: true },
  { id: LAYER.markings, name: 'Markings', visible: true, locked: false, prints: true },
  { id: LAYER.props, name: 'Props', visible: true, locked: false, prints: false },
  { id: LAYER.notes, name: 'Notes', visible: true, locked: false, prints: false },
];

export interface BoardPreset {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  readonly widthMm: number;
  readonly heightMm: number;
}

export const BOARD_PRESETS: readonly BoardPreset[] = [
  { id: 'sheet', label: '2400 × 1200 mm', detail: 'About one 8 × 4 ft sheet', widthMm: 2400, heightMm: 1200 },
  { id: 'double', label: '2400 × 2400 mm', detail: 'Two sheets side by side', widthMm: 2400, heightMm: 2400 },
  { id: 'banner', label: '3000 × 2000 mm', detail: 'A common flex banner', widthMm: 3000, heightMm: 2000 },
  { id: 'arena', label: '4500 × 2800 mm', detail: 'The RobotChallenge mat size', widthMm: 4500, heightMm: 2800 },
  { id: 'hall', label: '6000 × 4000 mm', detail: 'A large hall', widthMm: 6000, heightMm: 4000 },
  { id: 'a1', label: '841 × 594 mm', detail: 'A1 paper, for desk robots', widthMm: 841, heightMm: 594 },
];

export function createDocument(options: { title?: string; widthMm?: number; heightMm?: number; now?: Date } = {}): TrackDocument {
  const now = (options.now ?? new Date()).toISOString();
  return {
    format: FORMAT,
    schemaVersion: SCHEMA_VERSION,
    id: newId('t'),
    title: options.title ?? 'Untitled track',
    createdAt: now,
    updatedAt: now,
    displayUnit: 'mm',
    board: { widthMm: options.widthMm ?? 2400, heightMm: options.heightMm ?? 1200, color: '#ffffff' },
    line: { widthMm: 20, color: '#000000' },
    layers: DEFAULT_LAYERS,
    elements: [],
    guides: [],
    assets: {},
    rules: { profileId: 'general' },
    robot: DEFAULT_ROBOT,
    route: { turns: [] },
    titleBlock: { event: '', designer: '', notes: '' },
  };
}
