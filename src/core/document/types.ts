/**
 * The track document: the one description of a track that everything else is derived from.
 *
 * Units and axes, everywhere in this file:
 *   lengths are millimetres, angles are degrees, x grows right, y grows down,
 *   and (0, 0) is the top-left corner of the board.
 *
 * Documents are immutable. To change one, build a new one (see `edit.ts`). Unchanged parts are shared,
 * which is what makes undo cheap and lets derived geometry be cached per element.
 *
 * If you add or change a field: update `parse.ts` (which rebuilds documents from untrusted input),
 * raise SCHEMA_VERSION when old files would be misread, and add a step to `migrate.ts`.
 */
import type { NodeAnchor, PathShape } from '../geometry/path';
import type { Vec } from '../geometry/vec';
import type { RobotProfile } from '../robot/profile';
import type { RuleProfile } from '../rules/types';

export const FORMAT = 'trackforge/track';
export const SCHEMA_VERSION = 1;

export type Id = string;
/** `#rrggbb`, lower case. */
export type HexColor = string;
export type LengthUnit = 'mm' | 'cm' | 'in';

export interface TrackDocument {
  readonly format: typeof FORMAT;
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly id: Id;
  readonly title: string;
  /** ISO 8601, UTC. */
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Unit used to show lengths. Storage is always millimetres. */
  readonly displayUnit: LengthUnit;
  readonly board: Board;
  readonly line: LineDefaults;
  /** Bottom to top. */
  readonly layers: readonly Layer[];
  /** Bottom to top within a layer. */
  readonly elements: readonly TrackElement[];
  readonly guides: readonly Guide[];
  readonly assets: Readonly<Record<Id, ImageAsset>>;
  readonly rules: RuleSelection;
  readonly robot: RobotProfile;
  readonly route: RouteChoices;
  readonly titleBlock: TitleBlock;
}

export interface Board {
  readonly widthMm: number;
  readonly heightMm: number;
  readonly color: HexColor;
}

export interface LineDefaults {
  readonly widthMm: number;
  readonly color: HexColor;
}

export interface Layer {
  readonly id: Id;
  readonly name: string;
  readonly visible: boolean;
  readonly locked: boolean;
  /** Layers that do not print are for planning: props, measurements, a reference photo. */
  readonly prints: boolean;
}

export interface Guide {
  readonly id: Id;
  /** 'x' is a vertical guide at x = at. */
  readonly axis: 'x' | 'y';
  readonly at: number;
}

/** Printed on assembly sheets and reports. Nothing here is filled in automatically. */
export interface TitleBlock {
  readonly event: string;
  readonly designer: string;
  readonly notes: string;
}

export interface RuleSelection {
  readonly profileId: string;
  /** An edited copy of a profile. It travels with the document. */
  readonly custom?: RuleProfile;
}

export type Turn = 'left' | 'right' | 'straight';

/** Which way to go at the junctions where going straight on is not what the organiser wants. */
export interface RouteChoices {
  readonly turns: readonly RouteTurn[];
}

export interface RouteTurn {
  /** Where the robot arrives at the junction, on the line it arrives by. */
  readonly at: PathAnchor;
  /** It arrives travelling in the direction the line was drawn. */
  readonly forward: boolean;
  readonly turn: Turn;
}

export interface ImageAsset {
  readonly id: Id;
  readonly name: string;
  readonly mime: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly widthPx: number;
  readonly heightPx: number;
  /** Base64, without the `data:` prefix. */
  readonly data: string;
}

// ── Elements ──────────────────────────────────────────────────────────────

export interface ElementBase {
  readonly id: Id;
  readonly layerId: Id;
  /** Name given by the user. A default is derived from the element when absent. */
  readonly name?: string;
  readonly hidden?: boolean;
  readonly locked?: boolean;
  /** Elements that share a group are selected and moved together. */
  readonly groupId?: Id;
}

/** A line the robot can follow. */
export interface PathElement extends ElementBase {
  readonly type: 'path';
  readonly shape: PathShape;
  /** Overrides the document's line width. */
  readonly widthMm?: number;
  readonly cap: LineCap;
  readonly join: LineJoin;
  /** Dashes along the whole path. For part of a path, attach a span. */
  readonly dash?: Dash;
}

export type LineCap = 'flat' | 'round' | 'square';
export type LineJoin = 'sharp' | 'round';

export interface Dash {
  readonly onMm: number;
  readonly offMm: number;
}

/** A shape built from parameters. The geometry is derived, so the parameters stay editable. */
export interface ComponentElement extends ElementBase {
  readonly type: 'component';
  /** A key of the catalogue in `components/catalog.ts`. */
  readonly kind: string;
  readonly params: Readonly<Record<string, number>>;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly mirrored: boolean;
  readonly widthMm?: number;
  readonly join: LineJoin;
}

/** A place on a path: which path, and where along it. */
export interface PathAnchor extends NodeAnchor {
  /** A path element's id, or `<component id>/<n>` for the n-th line of a component. */
  readonly pathId: Id;
}

/** A stretch of a path that differs from the rest of it. `at` is the middle of the stretch. */
export interface SpanElement extends ElementBase {
  readonly type: 'span';
  readonly kind: SpanKind;
  readonly at: PathAnchor;
  readonly lengthMm: number;
  /** For 'dash'. */
  readonly dash?: Dash;
  /** For 'invert': width of the block behind the line. */
  readonly bandMm?: number;
  /** For 'width'. */
  readonly widthMm?: number;
}

export type SpanKind = 'gap' | 'dash' | 'invert' | 'width';

/** Either attached to a line, or free on the board. */
export type Placement =
  | { readonly on: 'path'; readonly at: PathAnchor }
  | { readonly on: 'board'; readonly x: number; readonly y: number; readonly rotation: number };

export interface MarkerElement extends ElementBase {
  readonly type: 'marker';
  readonly kind: MarkerKind;
  readonly place: Placement;
  readonly look: MarkerLook;
  /** Size along the direction of travel. */
  readonly alongMm: number;
  /** Size across the direction of travel. */
  readonly acrossMm: number;
  /** Sideways distance from the middle of the line to the middle of the marker. Positive is right. */
  readonly offsetMm: number;
  /** 'line' and 'board' follow the document's colours. */
  readonly color: InkColor;
  readonly label?: string;
  /** The robot travels against the direction the path was drawn in. */
  readonly reversed?: boolean;
}

export type MarkerKind = 'start' | 'finish' | 'startFinish' | 'checkpoint' | 'turn' | 'corner' | 'mark' | 'arrow';
export type MarkerLook = 'box' | 'ring' | 'arrow';
export type InkColor = 'line' | 'board' | HexColor;

/** An area of the mat. */
export interface ZoneElement extends ElementBase {
  readonly type: 'zone';
  readonly outline: PathShape;
  readonly fill: InkColor;
  /** Lines that pass through are drawn in the board colour. */
  readonly flipsLine: boolean;
}

/** A physical object on the mat. Props do not print; bridges and ramps leave placement marks. */
export interface PropElement extends ElementBase {
  readonly type: 'prop';
  readonly kind: PropKind;
  readonly place: Placement;
  readonly alongMm: number;
  readonly acrossMm: number;
  readonly heightMm: number;
  readonly offsetMm: number;
}

export type PropKind = 'obstacle' | 'cylinder' | 'bridge' | 'ramp' | 'seesaw' | 'bump';

export interface TextElement extends ElementBase {
  readonly type: 'text';
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly text: string;
  /** Font size: roughly the height of a capital letter times 1.4. */
  readonly sizeMm: number;
  readonly align: 'start' | 'middle' | 'end';
  readonly bold: boolean;
  readonly color: InkColor;
}

/** A logo to print, or a reference photo to trace. x and y are the centre. */
export interface ImageElement extends ElementBase {
  readonly type: 'image';
  readonly assetId: Id;
  readonly x: number;
  readonly y: number;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly rotation: number;
  /** Left and right are swapped. */
  readonly mirrored?: boolean;
  readonly opacity: number;
}

/** A measurement between two points. Its value is always computed, never stored. */
export interface DimensionElement extends ElementBase {
  readonly type: 'dimension';
  readonly a: Vec;
  readonly b: Vec;
  /** Distance of the dimension line from the points. */
  readonly offsetMm: number;
}

export type TrackElement =
  | PathElement
  | ComponentElement
  | SpanElement
  | MarkerElement
  | ZoneElement
  | PropElement
  | TextElement
  | ImageElement
  | DimensionElement;

export type ElementType = TrackElement['type'];
export type ElementOf<T extends ElementType> = Extract<TrackElement, { type: T }>;
