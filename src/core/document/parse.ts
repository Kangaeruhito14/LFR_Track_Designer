/**
 * Reads a track document from untrusted input: a file, a link, or storage written by an older version.
 *
 * It never passes the input through. It builds a new document from the fields it knows, checks every
 * value, and leaves everything else behind. A damaged element is skipped and reported, so one bad
 * item does not cost the user the whole track.
 */
import { componentShapes } from '../components/place';
import { type PathNode, type PathShape, flattenPath, makeNode, resolvePath } from '../geometry/path';
import { DEFAULT_ROBOT, ROBOT_FIELDS, type RobotProfile } from '../robot/profile';
import type { Limit, RuleItem, RuleProfile } from '../rules/types';
import { DEFAULT_LAYERS, createDocument } from './create';
import { ID_PATTERN, newId } from './ids';
import { migrate } from './migrate';
import {
  type Board, type Dash, FORMAT, type Guide, type ImageAsset, type Layer, type PathAnchor, type Placement,
  type RouteTurn, SCHEMA_VERSION, type TrackDocument, type TrackElement,
} from './types';

export const LIMITS = {
  elements: 5000,
  nodesPerPath: 5000,
  nodesInTotal: 60000,
  layers: 50,
  guides: 200,
  text: 2000,
  assetBytes: 12_000_000,
  assetsInTotalBytes: 30_000_000,
  /** Boards larger than this are a mistake in units. 50 m. */
  boardMm: 50_000,
  coordinateMm: 200_000,
  /**
   * All lines together. Real tracks stay under 100 m. A few bytes can describe a line of any length,
   * and every check has to walk along it, so without this a small file could freeze the program.
   */
  lengthInTotalMm: 2_000_000,
  /** Points it takes to draw every curve. */
  curvePoints: 400_000,
} as const;

export type ParseResult =
  | { readonly ok: true; readonly doc: TrackDocument; readonly warnings: readonly string[] }
  | { readonly ok: false; readonly error: string };

type Raw = Record<string, unknown>;

/** Thrown inside one element to skip it. Never leaves this file. */
class Bad extends Error {}

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function num(v: unknown, min: number, max: number, fallback?: number): number {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.min(max, Math.max(min, v));
  if (fallback === undefined) throw new Bad('a number is missing');
  return fallback;
}
const optional = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined;

const xy = (v: unknown): number => num(v, -LIMITS.coordinateMm, LIMITS.coordinateMm);
const size = (v: unknown, fallback?: number): number => num(v, 0.01, LIMITS.boardMm, fallback);

/** Control characters have no place in a name. New lines are kept for text blocks and notes. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const str = (v: unknown, max: number, fallback = ''): string =>
  typeof v === 'string' ? v.replace(CONTROL, '').slice(0, max) : fallback;

const flag = (v: unknown, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback);

function oneOf<T extends string>(v: unknown, options: readonly T[], fallback?: T): T {
  if (options.includes(v as T)) return v as T;
  if (fallback === undefined) throw new Bad('an unknown kind');
  return fallback;
}

function id(v: unknown): string {
  if (typeof v === 'string' && ID_PATTERN.test(v)) return v;
  throw new Bad('an id is missing');
}

const HEX = /^#[0-9a-f]{6}$/;
const color = (v: unknown, fallback: string): string =>
  typeof v === 'string' && HEX.test(v.toLowerCase()) ? v.toLowerCase() : fallback;
const ink = (v: unknown, fallback: string): string => (v === 'line' || v === 'board' ? v : color(v, fallback));

const date = (v: unknown, fallback: string): string =>
  typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : fallback;

const vec = (v: unknown): { x: number; y: number } => {
  if (!isObject(v)) throw new Bad('a point is missing');
  return { x: xy(v.x), y: xy(v.y) };
};

function dash(v: unknown): Dash | undefined {
  if (!isObject(v)) return undefined;
  const onMm = optional(v.onMm, 0.5, 5000);
  const offMm = optional(v.offMm, 0.5, 5000);
  return onMm !== undefined && offMm !== undefined ? { onMm, offMm } : undefined;
}

/** Leaves out keys whose value is undefined, so documents stay small and comparable. */
function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

class Reader {
  private nodes = 0;
  private length = 0;
  private points = 0;

  /** Counts the geometry of an item against the limits for the whole document. */
  private spend(shapes: readonly PathShape[]): void {
    let length = 0;
    let points = 0;
    for (const shape of shapes) {
      const path = resolvePath(shape);
      length += path.length;
      if (this.length + length > LIMITS.lengthInTotalMm) throw new Bad('the lines are too long');
      points += flattenPath(path).points.length;
      if (this.points + points > LIMITS.curvePoints) throw new Bad('the curves are too detailed');
    }
    this.length += length;
    this.points += points;
  }

  shape(v: unknown): PathShape {
    if (!isObject(v)) throw new Bad('a shape is missing');
    const raw = list(v.nodes);
    if (raw.length < 2) throw new Bad('a line needs two points');
    if (raw.length > LIMITS.nodesPerPath) throw new Bad('a line has too many points');
    this.nodes += raw.length;
    if (this.nodes > LIMITS.nodesInTotal) throw new Bad('the track has too many points');
    const seen = new Set<string>();
    const nodes = raw.map((n): PathNode => {
      if (!isObject(n)) throw new Bad('a point is damaged');
      const nodeId = id(n.id);
      if (seen.has(nodeId)) throw new Bad('two points share an id');
      seen.add(nodeId);
      return makeNode({
        id: nodeId, x: xy(n.x), y: xy(n.y),
        in: isObject(n.in) ? vec(n.in) : undefined,
        out: isObject(n.out) ? vec(n.out) : undefined,
        bulge: optional(n.bulge, -60, 60),
        radius: optional(n.radius, 0, LIMITS.boardMm),
      });
    });
    return { nodes, closed: flag(v.closed) };
  }

  anchor(v: unknown): PathAnchor {
    if (!isObject(v)) throw new Bad('an attachment is missing');
    return { pathId: id(v.pathId), nodeId: id(v.nodeId), f: num(v.f, 0, 1, 0) };
  }

  place(v: unknown): Placement {
    if (isObject(v) && v.on === 'path') return { on: 'path', at: this.anchor(v.at) };
    if (isObject(v) && v.on === 'board') {
      return { on: 'board', x: xy(v.x), y: xy(v.y), rotation: num(v.rotation, -360, 360, 0) };
    }
    throw new Bad('a position is missing');
  }

  element(v: unknown, layers: ReadonlySet<string>, fallbackLayer: string): TrackElement {
    const element = this.fields(v, layers, fallbackLayer);
    if (element.type === 'path') this.spend([element.shape]);
    else if (element.type === 'zone') this.spend([element.outline]);
    else if (element.type === 'component') this.spend(componentShapes(element));
    return element;
  }

  private fields(v: unknown, layers: ReadonlySet<string>, fallbackLayer: string): TrackElement {
    if (!isObject(v)) throw new Bad('an item is damaged');
    const layerId = typeof v.layerId === 'string' && layers.has(v.layerId) ? v.layerId : fallbackLayer;
    const base = compact({
      id: id(v.id), layerId,
      name: typeof v.name === 'string' && v.name.trim() ? str(v.name, 120) : undefined,
      hidden: v.hidden === true ? true : undefined,
      locked: v.locked === true ? true : undefined,
      groupId: typeof v.groupId === 'string' && ID_PATTERN.test(v.groupId) ? v.groupId : undefined,
    });
    switch (v.type) {
      case 'path':
        return compact({
          ...base, type: 'path' as const, shape: this.shape(v.shape),
          widthMm: optional(v.widthMm, 0.5, 500),
          cap: oneOf(v.cap, ['flat', 'round', 'square'], 'flat'),
          join: oneOf(v.join, ['sharp', 'round'], 'sharp'),
          dash: dash(v.dash),
        });
      case 'component': {
        const params: Record<string, number> = {};
        if (isObject(v.params)) {
          for (const [key, value] of Object.entries(v.params).slice(0, 20)) {
            if (/^[a-z]{1,20}$/i.test(key) && typeof value === 'number' && Number.isFinite(value)) params[key] = value;
          }
        }
        return compact({
          ...base, type: 'component' as const, kind: str(v.kind, 40), params, x: xy(v.x), y: xy(v.y),
          rotation: num(v.rotation, -360, 360, 0), mirrored: flag(v.mirrored),
          widthMm: optional(v.widthMm, 0.5, 500), join: oneOf(v.join, ['sharp', 'round'], 'sharp'),
        });
      }
      case 'span':
        return compact({
          ...base, type: 'span' as const, kind: oneOf(v.kind, ['gap', 'dash', 'invert', 'width']),
          at: this.anchor(v.at), lengthMm: size(v.lengthMm), dash: dash(v.dash),
          bandMm: optional(v.bandMm, 1, 5000), widthMm: optional(v.widthMm, 0.5, 500),
        });
      case 'marker':
        return compact({
          ...base, type: 'marker' as const,
          kind: oneOf(v.kind, ['start', 'finish', 'startFinish', 'checkpoint', 'turn', 'corner', 'mark', 'arrow']),
          place: this.place(v.place), look: oneOf(v.look, ['box', 'ring', 'arrow'], 'box'),
          alongMm: size(v.alongMm), acrossMm: size(v.acrossMm), offsetMm: num(v.offsetMm, -20000, 20000, 0),
          color: ink(v.color, 'line'),
          label: typeof v.label === 'string' && v.label.trim() ? str(v.label, 80) : undefined,
          reversed: v.reversed === true ? true : undefined,
        });
      case 'zone':
        return { ...base, type: 'zone', outline: this.shape(v.outline), fill: ink(v.fill, 'line'), flipsLine: flag(v.flipsLine) };
      case 'prop':
        return {
          ...base, type: 'prop', kind: oneOf(v.kind, ['obstacle', 'cylinder', 'bridge', 'ramp', 'seesaw', 'bump']),
          place: this.place(v.place), alongMm: size(v.alongMm), acrossMm: size(v.acrossMm),
          heightMm: num(v.heightMm, 0, 5000, 0), offsetMm: num(v.offsetMm, -20000, 20000, 0),
        };
      case 'text':
        return {
          ...base, type: 'text', x: xy(v.x), y: xy(v.y), rotation: num(v.rotation, -360, 360, 0),
          text: str(v.text, LIMITS.text), sizeMm: num(v.sizeMm, 1, 5000), align: oneOf(v.align, ['start', 'middle', 'end'], 'start'),
          bold: flag(v.bold), color: ink(v.color, 'line'),
        };
      case 'image':
        return {
          ...base, type: 'image', assetId: id(v.assetId), x: xy(v.x), y: xy(v.y), widthMm: size(v.widthMm),
          heightMm: size(v.heightMm), rotation: num(v.rotation, -360, 360, 0), mirrored: v.mirrored === true ? true : undefined, opacity: num(v.opacity, 0, 1, 1),
        };
      case 'dimension':
        return { ...base, type: 'dimension', a: vec(v.a), b: vec(v.b), offsetMm: num(v.offsetMm, -20000, 20000, 0) };
      default:
        throw new Bad('an unknown kind of item');
    }
  }
}

// ── The parts around the elements ─────────────────────────────────────────

function board(v: unknown): Board {
  const raw = isObject(v) ? v : {};
  return {
    widthMm: num(raw.widthMm, 10, LIMITS.boardMm, 2400), heightMm: num(raw.heightMm, 10, LIMITS.boardMm, 1200),
    color: color(raw.color, '#ffffff'),
  };
}

function layers(v: unknown): Layer[] {
  const seen = new Set<string>();
  const found = list(v).slice(0, LIMITS.layers).flatMap((raw): Layer[] => {
    if (!isObject(raw) || typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id) || seen.has(raw.id)) return [];
    seen.add(raw.id);
    return [{
      id: raw.id, name: str(raw.name, 60, 'Layer') || 'Layer', visible: flag(raw.visible, true), locked: flag(raw.locked),
      prints: flag(raw.prints, true),
    }];
  });
  return found.length > 0 ? found : [...DEFAULT_LAYERS];
}

const guides = (v: unknown): Guide[] =>
  list(v).slice(0, LIMITS.guides).flatMap((raw): Guide[] =>
    isObject(raw) && (raw.axis === 'x' || raw.axis === 'y') && typeof raw.at === 'number' && Number.isFinite(raw.at)
      ? [{ id: newId('u'), axis: raw.axis, at: num(raw.at, -LIMITS.coordinateMm, LIMITS.coordinateMm) }] : [],
  );

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

function assets(v: unknown, warnings: string[]): Record<string, ImageAsset> {
  const found: Record<string, ImageAsset> = {};
  let total = 0;
  if (!isObject(v)) return found;
  for (const [key, raw] of Object.entries(v)) {
    const mime = isObject(raw) ? raw.mime : undefined;
    if (
      !isObject(raw) || !ID_PATTERN.test(key) || typeof raw.data !== 'string' || raw.data.length > LIMITS.assetBytes * 1.4
      || !BASE64.test(raw.data) || (mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/webp')
      || (total += raw.data.length * 0.75) > LIMITS.assetsInTotalBytes
    ) {
      warnings.push('An image could not be read and was left out.');
      continue;
    }
    found[key] = {
      id: key, name: str(raw.name, 120, 'Image'), mime, data: raw.data,
      widthPx: num(raw.widthPx, 1, 100000, 1), heightPx: num(raw.heightPx, 1, 100000, 1),
    };
  }
  return found;
}

export function parseRobot(v: unknown): RobotProfile {
  const raw = isObject(v) ? v : {};
  const robot: Record<string, unknown> = { name: str(raw.name, 60) || DEFAULT_ROBOT.name };
  for (const field of ROBOT_FIELDS) robot[field.key] = num(raw[field.key], field.min, field.max, DEFAULT_ROBOT[field.key]);
  robot.sensorCount = Math.round(robot.sensorCount as number);
  return robot as unknown as RobotProfile;
}

/** Links in a rule profile are shown to the user, so only web addresses are allowed. */
export const safeUrl = (v: unknown): string | undefined => {
  if (typeof v !== 'string' || v.length > 500) return undefined;
  try {
    const url = new URL(v);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
};

export function parseRuleProfile(v: unknown): RuleProfile | undefined {
  if (!isObject(v) || typeof v.id !== 'string' || !ID_PATTERN.test(v.id)) return undefined;
  const seen = new Set<string>();
  const items = list(v.items).slice(0, 200).flatMap((raw): RuleItem[] => {
    // One rule per check. A second one could only contradict the first.
    if (!isObject(raw) || typeof raw.check !== 'string' || seen.has(raw.check)) return [];
    seen.add(raw.check);
    const limit = isObject(raw.limit)
      ? compact<Limit>({
        min: optional(raw.limit.min, -1e6, 1e6), max: optional(raw.limit.max, -1e6, 1e6),
        target: optional(raw.limit.target, -1e6, 1e6), tolerance: optional(raw.limit.tolerance, 0, 1e6),
        allowed: typeof raw.limit.allowed === 'boolean' ? raw.limit.allowed : undefined,
      })
      : undefined;
    return [compact({
      check: str(raw.check, 40), status: oneOf(raw.status, ['limit', 'unspecified', 'manual'], 'manual'), limit,
      severity: oneOf(raw.severity, ['error', 'warning', 'info'], 'warning'),
      clause: typeof raw.clause === 'string' ? str(raw.clause, 40) : undefined, text: str(raw.text, 600),
    })];
  });
  return compact({
    id: v.id, name: str(v.name, 120, 'Custom rules') || 'Custom rules', organiser: str(v.organiser, 120), edition: str(v.edition, 120),
    sourceUrl: safeUrl(v.sourceUrl), readOn: typeof v.readOn === 'string' ? str(v.readOn, 10) : undefined,
    summary: str(v.summary, 600), items,
  });
}

function dropLooseEnds(elements: TrackElement[], assetIds: ReadonlySet<string>, warnings: string[]): TrackElement[] {
  const lines = new Set(elements.filter((e) => e.type === 'path' || e.type === 'component').map((e) => e.id));
  const kept = elements.filter((e) => {
    if (e.type === 'image') return assetIds.has(e.assetId);
    const at = e.type === 'span' ? e.at : (e.type === 'marker' || e.type === 'prop') && e.place.on === 'path' ? e.place.at : null;
    return !at || lines.has(at.pathId.split('/')[0]);
  });
  const lost = elements.length - kept.length;
  if (lost > 0) warnings.push(`${lost} ${lost === 1 ? 'item was' : 'items were'} attached to something that is not in the file, and left out.`);
  return kept;
}

/** Reads a document from parsed JSON. */
export function parseDocument(input: unknown): ParseResult {
  if (!isObject(input) || input.format !== FORMAT) {
    return { ok: false, error: 'This is not a TrackForge track file.' };
  }
  const upgraded = migrate(input);
  if ('error' in upgraded) return { ok: false, error: upgraded.error };
  const raw: Raw = upgraded.raw;

  const reader = new Reader();
  const now = new Date().toISOString();
  const blank = createDocument();
  const allLayers = layers(raw.layers);
  const layerIds = new Set(allLayers.map((l) => l.id));

  const rawElements = list(raw.elements);
  if (rawElements.length > LIMITS.elements) {
    return { ok: false, error: `This track has more than ${LIMITS.elements} items, which is more than the editor supports.` };
  }
  const seen = new Set<string>();
  const problems = new Map<string, number>();
  const elements: TrackElement[] = [];
  for (const item of rawElements) {
    try {
      const element = reader.element(item, layerIds, allLayers[0].id);
      if (seen.has(element.id)) throw new Bad('two items share an id');
      seen.add(element.id);
      elements.push(element);
    } catch (e) {
      if (!(e instanceof Bad)) throw e;
      problems.set(e.message, (problems.get(e.message) ?? 0) + 1);
    }
  }
  const warnings = [...problems].map(([why, n]) => `${n} ${n === 1 ? 'item was' : 'items were'} left out: ${why}.`);
  const images = assets(raw.assets, warnings);

  const rules = isObject(raw.rules) ? raw.rules : {};
  const custom = parseRuleProfile(rules.custom);
  const route = isObject(raw.route) ? raw.route : {};
  const line = isObject(raw.line) ? raw.line : {};
  const titleBlock = isObject(raw.titleBlock) ? raw.titleBlock : {};

  const turns = list(route.turns).slice(0, 2000).flatMap((t): RouteTurn[] => {
    try {
      if (!isObject(t)) return [];
      return [{ at: reader.anchor(t.at), forward: flag(t.forward, true), turn: oneOf(t.turn, ['left', 'right', 'straight']) }];
    } catch {
      return [];
    }
  });

  return {
    ok: true,
    warnings,
    doc: {
      format: FORMAT,
      schemaVersion: SCHEMA_VERSION,
      id: typeof raw.id === 'string' && ID_PATTERN.test(raw.id) ? raw.id : newId('t'),
      title: str(raw.title, 120).trim() || 'Untitled track',
      createdAt: date(raw.createdAt, now),
      updatedAt: date(raw.updatedAt, now),
      displayUnit: oneOf(raw.displayUnit, ['mm', 'cm', 'in'], 'mm'),
      board: board(raw.board),
      line: { widthMm: num(line.widthMm, 0.5, 500, blank.line.widthMm), color: color(line.color, blank.line.color) },
      layers: allLayers,
      elements: dropLooseEnds(elements, new Set(Object.keys(images)), warnings),
      guides: guides(raw.guides),
      assets: images,
      rules: compact({ profileId: typeof rules.profileId === 'string' ? str(rules.profileId, 60) : 'general', custom }),
      robot: parseRobot(raw.robot),
      route: { turns },
      titleBlock: { event: str(titleBlock.event, 120), designer: str(titleBlock.designer, 120), notes: str(titleBlock.notes, LIMITS.text) },
    },
  };
}

/** Reads a document from file text. */
export function parseDocumentText(text: string): ParseResult {
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is damaged: it is not valid JSON.' };
  }
  return parseDocument(input);
}

/** Writes a document. Two spaces of indentation keep files readable and diffs small. */
export const writeDocument = (doc: TrackDocument): string => `${JSON.stringify(doc, null, 2)}\n`;
