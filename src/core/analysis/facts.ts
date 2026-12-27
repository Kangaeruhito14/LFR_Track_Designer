/** The numbers people ask about first. Shown in the studio, in the track list and on printed sheets. */
import { trackPaths } from '../document/paths';
import type { TrackDocument } from '../document/types';
import { buildGraph } from '../topology/graph';
import { findRoute } from '../topology/route';
import { findBends } from './bends';

export interface TrackFacts {
  /** All lines together, mm. */
  readonly inkMm: number;
  /** From start to finish, or once round. Null while there is no complete route. */
  readonly routeMm: number | null;
  readonly lap: boolean;
  /** Rounded bends. */
  readonly bends: number;
  /** Radius of the tightest rounded bend, mm. */
  readonly tightestMm: number | null;
  /** Corners without a radius. */
  readonly corners: number;
  readonly junctions: number;
}

export function factsOf(doc: TrackDocument): TrackFacts {
  const bends = findBends(doc);
  const round = bends.filter((b) => b.radiusMm > 0);
  const route = findRoute(doc);
  const complete = route.status === 'reached' || route.status === 'lap';
  return {
    inkMm: trackPaths(doc).reduce((sum, p) => sum + p.path.length, 0),
    routeMm: complete ? route.lengthMm : null,
    lap: route.status === 'lap',
    bends: round.length,
    tightestMm: round.length > 0 ? round.reduce((r, b) => Math.min(r, b.radiusMm), Infinity) : null,
    corners: bends.length - round.length,
    junctions: buildGraph(doc).nodes.filter((n) => n.kind === 'junction').length,
  };
}
