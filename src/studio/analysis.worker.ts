/** Checks and test drives, away from the page, so that drawing never has to wait for them. */
import { estimateSpeed } from '@/core/analysis/course';
import { type TrackFacts, factsOf } from '@/core/analysis/facts';
import type { TrackDocument, Turn } from '@/core/document/types';
import type { Vec } from '@/core/geometry/vec';
import { type DriveResult, drive } from '@/core/robot/drive';
import { checkTrack } from '@/core/rules/report';
import type { RuleReport } from '@/core/rules/types';
import { type RouteLeg, type RouteStatus, findRoute } from '@/core/topology/route';

/** One time that the robot comes to a junction and has to choose. `node` tells which junction it is. */
export interface Choice {
  readonly node: number;
  readonly point: Vec;
  readonly arrive: { readonly pathId: string; readonly s: number; readonly forward: boolean };
  readonly legMm: number;
  readonly options: readonly { readonly turn: Turn; readonly turnDeg: number }[];
  readonly taken: Turn | null;
  readonly why: 'straight' | 'chosen' | 'guess';
}

export interface Analysis {
  readonly report: RuleReport;
  readonly facts: TrackFacts;
  readonly route: { readonly status: RouteStatus; readonly legs: readonly RouteLeg[]; readonly choices: readonly Choice[] };
  /** Points of the route with the speed the robot could drive there, for colouring the line. */
  readonly speeds: { readonly points: readonly Vec[]; readonly speed: readonly number[]; readonly seconds: number; readonly top: number } | null;
}

export type Request =
  | { readonly id: number; readonly kind: 'analyse'; readonly doc: TrackDocument }
  | { readonly id: number; readonly kind: 'drive'; readonly doc: TrackDocument; readonly pace: number };
export type Answer =
  | { readonly id: number; readonly kind: 'analyse'; readonly result: Analysis }
  | { readonly id: number; readonly kind: 'drive'; readonly result: DriveResult }
  | { readonly id: number; readonly kind: 'failed'; readonly message: string };

function analyse(doc: TrackDocument): Analysis {
  const route = findRoute(doc);
  const estimate = estimateSpeed(doc, doc.robot, route);
  const every = estimate ? Math.max(1, Math.ceil(estimate.course.length / 1500)) : 1;
  const some = estimate ? estimate.course.map((c, i) => ({ c, v: estimate.speeds[i], i })).filter(({ c, i }) => i % every === 0 || c.corner !== undefined) : [];
  return {
    report: checkTrack(doc),
    facts: factsOf(doc),
    route: {
      status: route.status,
      legs: route.legs,
      choices: route.decisions.map((d) => ({
        node: d.node, point: d.point, arrive: d.arrive, legMm: d.legMm, why: d.why, taken: d.options[d.taken]?.name ?? null,
        options: d.options.flatMap((o) => (o.name ? [{ turn: o.name, turnDeg: o.turnDeg }] : [])),
      })),
    },
    speeds: estimate ? { points: some.map(({ c }) => c.point), speed: some.map(({ v }) => v), seconds: estimate.seconds, top: estimate.topSpeed } : null,
  };
}

self.onmessage = ({ data }: MessageEvent<Request>) => {
  let answer: Answer;
  try {
    answer = data.kind === 'analyse' ? { id: data.id, kind: 'analyse', result: analyse(data.doc) }
      : { id: data.id, kind: 'drive', result: drive(data.doc, { pace: data.pace }) };
  } catch (error) {
    answer = { id: data.id, kind: 'failed', message: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(answer);
};
