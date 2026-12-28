/**
 * Checks that need no rulebook: is this a track a robot can drive at all, and will it print the way
 * it looks?
 */
import { closeApproaches, edgeGaps } from '../analysis/clearance';
import { contrast } from '../color';
import type { TrackDocument } from '../document/types';
import { elementIdOf, isVisible, poseOf, trackPaths } from '../document/paths';
import { dist } from '../geometry/vec';
import { MAX_CROSSINGS, type NearMiss } from '../topology/contacts';
import { buildGraph } from '../topology/graph';
import { findRoute, finishMarkers, startMarkers } from '../topology/route';
import { formatDistance } from '../units';
import type { Finding, Severity } from './types';

type Draft = Omit<Finding, 'id'>;

/** Two ends that nearly meet each report the other. One is enough, if possible the one that can be moved. */
function oncePerGap(misses: readonly NearMiss[], movable: (m: NearMiss) => boolean): NearMiss[] {
  const kept: NearMiss[] = [];
  /** Where in `kept` the ends stand that report a certain line. Drawings can have thousands of them. */
  const places = new Map<string, number[]>();
  for (const m of misses) {
    const twin = (places.get(`${m.target.pathId} ${m.end.pathId}`) ?? [])
      .find((i) => dist(kept[i].point, m.point) <= dist(kept[i].point, kept[i].targetPoint) + dist(m.point, m.targetPoint) + 1);
    if (twin === undefined) {
      const key = `${m.end.pathId} ${m.target.pathId}`;
      places.set(key, [...(places.get(key) ?? []), kept.length]);
      kept.push(m);
    } else if (!movable(kept[twin]) && movable(m)) kept[twin] = m;
  }
  return kept;
}

const cache = new WeakMap<TrackDocument, Finding[]>();

export function checkDrawing(doc: TrackDocument): Finding[] {
  let findings = cache.get(doc);
  if (!findings) cache.set(doc, (findings = compute(doc)));
  return findings;
}

/** Why the route is not complete. Nothing when it is, or when there are no lines. */
export const routeProblem = (drawing: readonly Finding[]): Finding | undefined =>
  drawing.find((f) => f.check === 'start' || f.check === 'finish' || f.check === 'route');

function compute(doc: TrackDocument): Finding[] {
  const found: Draft[] = [];
  const note = (check: string, severity: Severity, title: string, detail: string, extra: Partial<Draft> = {}): void => {
    found.push({ check, severity, title, detail, at: [], elementIds: [], ...extra });
  };
  const paths = trackPaths(doc);
  if (paths.length === 0) return [];

  const graph = buildGraph(doc);
  const route = findRoute(doc);
  routeNotes();
  joinNotes();
  boardNotes();
  robotNotes();
  return found.map((f, i) => ({ ...f, id: `drawing-${f.check}-${i}` }));

  function routeNotes(): void {
    const starts = startMarkers(doc);
    const finishes = finishMarkers(doc);
    const end = route.legs.length > 0 ? lastPoint() : [];
    if (starts.length > 1) {
      note('starts', 'warning', 'There is more than one start', 'Only the first one is used.', { elementIds: starts.slice(1).map((m) => m.id), at: starts.slice(1).flatMap(placeOf) });
    }
    if (finishes.length > 1) {
      note('finishes', 'warning', 'There is more than one finish', 'Only the first one is used.', { elementIds: finishes.slice(1).map((m) => m.id), at: finishes.slice(1).flatMap(placeOf) });
    }
    switch (route.status) {
      case 'no-start':
        note('start', 'warning', 'There is no start yet', 'Add a start marker, and the route, its length and the test drive appear.', { fix: { kind: 'add-marker', marker: 'start' } });
        break;
      case 'start-off-line':
        note('start', 'error', 'The start is not on a line', 'Drag the start marker onto the line where the robot sets off.', { elementIds: [starts[0].id], at: placeOf(starts[0]) });
        break;
      case 'no-finish':
        note('finish', 'warning', 'There is no finish yet', 'Add a finish marker where the run ends.', { at: end, fix: { kind: 'add-marker', marker: 'finish' } });
        break;
      case 'finish-off-line':
        note('finish', 'error', 'The finish is not on a line', 'Drag the finish marker onto the line where the run ends.', { elementIds: [finishes[0].id], at: placeOf(finishes[0]) });
        break;
      case 'dead-end':
      case 'endless': {
        const stuck = route.status === 'dead-end' ? 'the line ends here' : 'it goes round in circles';
        if (route.fix) {
          const n = route.fix.length;
          const chosen = route.decisions.some((d) => d.why === 'chosen');
          note(
            'route', 'error', chosen ? 'The chosen way does not lead to the finish' : 'Going straight on does not lead to the finish',
            `${chosen ? 'The robot turns where you chose' : 'If the robot goes straight on at every junction'}, ${chosen ? 'and then ' : ''}${stuck}. ${n === 0 ? 'Going straight on at every junction leads' : n === 1 ? 'One turn leads' : `${n} turns lead`} to the finish.`,
            { at: end, fix: { kind: 'use-turns', turns: route.fix } },
          );
        } else {
          note('route', 'error', 'The finish cannot be reached', `From the start, ${stuck}, and no other way leads to the finish.`, { at: end });
        }
        break;
      }
      default:
    }
    for (const d of route.decisions) {
      if (d.why === 'guess') note('guess', 'info', 'The robot could go either way here', 'No branch goes straight on. Click the junction to choose the right one.', { at: [d.point] });
    }
  }

  function joinNotes(): void {
    if (!graph.contacts.complete) {
      note('too-many', 'error', 'There are too many crossings to check', `Only the first ${MAX_CROSSINGS} were looked at, so the route and the checks are not complete. Was something copied many times by accident?`);
    }
    const movable = new Set(doc.elements.flatMap((e) => (e.type === 'path' && !e.locked ? [e.id] : [])));
    const drawn = (m: NearMiss): boolean => movable.has(elementIdOf(m.end.pathId));
    for (const m of oncePerGap(graph.contacts.nearMisses, drawn)) {
      note('near-miss', 'warning', 'This line stops just short', `There is ${formatDistance(m.gapMm)} of white between the end and the next line. On the printed mat that is a gap.`, {
        at: [m.point], elementIds: [elementIdOf(m.end.pathId)], measured: m.gapMm, limit: 0, value: formatDistance(m.gapMm),
        ...(drawn(m) ? { fix: { kind: 'snap-end', pathId: m.end.pathId, side: m.end.side, to: m.targetPoint } } : {}),
      });
    }
    for (const o of graph.contacts.overlaps) {
      note('overlap', 'warning', 'Two lines lie on top of each other', `They share the same place for ${formatDistance(o.lengthMm)}. One of them is probably a copy left behind.`, { at: [o.from, o.to], elementIds: [elementIdOf(o.a), elementIdOf(o.b)] });
    }
    if (route.start) {
      const parts = new Set<number>();
      graph.edges.forEach((e, i) => {
        if (route.roles[i] !== 'island' || parts.has(graph.part[e.from])) return;
        parts.add(graph.part[e.from]);
        note('island', 'warning', 'This line is not connected to the route', 'A robot that starts at the start marker can never get here.', { at: [graph.nodes[e.from].point], elementIds: [elementIdOf(e.pathId)] });
      });
      graph.edges.forEach((e, i) => {
        const loose = [e.from, e.to].find((n) => graph.nodes[n].kind === 'end');
        if (route.roles[i] === 'dead-end' && loose !== undefined) {
          note('branch', 'info', 'This branch goes nowhere', `It ends after ${formatDistance(e.s1 - e.s0)}. That is fine if it is meant to be a dead end.`, { at: [graph.nodes[loose].point], elementIds: [elementIdOf(e.pathId)] });
        }
      });
    }
    for (const e of doc.elements) {
      if (e.type !== 'prop' || e.kind !== 'bridge' || !isVisible(doc, e)) continue;
      if (!graph.contacts.bridged.some((b) => b.bridgeId === e.id)) {
        const pose = poseOf(doc, e);
        note('bridge', 'warning', 'This bridge does not cross anything', 'Move it to the place where one line should pass over the other.', { at: pose ? [pose.point] : [], elementIds: [e.id] });
      }
    }
  }

  function boardNotes(): void {
    for (const g of edgeGaps(doc)) {
      if (g.spaceMm < -0.01) note('board', 'error', 'The line runs off the board', `It sticks out by ${formatDistance(-g.spaceMm)} and would be cut off in print.`, { at: [g.point], elementIds: [g.elementId], measured: g.spaceMm, limit: 0, value: formatDistance(-g.spaceMm) });
    }
    for (const p of paths) {
      for (const c of p.path.corners) {
        if (c.requested > 0 && c.radius < c.requested - 0.5) {
          const own = doc.elements.find((e) => e.id === p.elementId);
          note('corner', 'warning', 'This corner has no room for its radius', `It asks for ${formatDistance(c.requested)} and gets ${formatDistance(c.radius)}, because the lines next to it are too short.`, {
            at: [c.point], elementIds: [p.elementId], measured: c.radius, limit: c.requested, value: formatDistance(c.radius),
            ...(own?.type === 'path' ? { fix: { kind: 'fit-corner', pathId: p.id, nodeId: p.shape.nodes[c.node].id, radius: Math.floor(c.radius * 10) / 10 } } : {}),
          });
        }
      }
    }
    const ratio = contrast(doc.line.color, doc.board.color);
    if (ratio < 4.5) {
      note('contrast', 'warning', 'Line and board look too similar', 'Sensors need a strong difference between the two. Black on white is the safest choice.', { measured: ratio, limit: 4.5 });
    }
  }

  function robotNotes(): void {
    const { sensorCount, sensorPitchMm, name } = doc.robot;
    const bar = (sensorCount - 1) * sensorPitchMm;
    const reach = bar / 2 + Math.max(...paths.map((p) => p.widthMm)) / 2;
    for (const a of closeApproaches(doc, reach).slice(0, 20)) {
      note('sensors', 'info', 'A robot can see two lines here', `The sensor bar of "${name}" is ${formatDistance(bar)} wide, and the next line is only ${formatDistance(a.centreMm)} away.`, { at: [a.a.point, a.b.point], elementIds: [a.a.elementId, a.b.elementId], measured: a.centreMm, limit: reach, value: formatDistance(a.centreMm) });
    }
  }

  function placeOf(marker: Parameters<typeof poseOf>[1]) {
    const pose = poseOf(doc, marker);
    return pose ? [pose.point] : [];
  }

  function lastPoint() {
    const leg = route.legs[route.legs.length - 1];
    const edge = graph.edges[leg.edge];
    return [graph.nodes[leg.to >= leg.from ? edge.to : edge.from].point];
  }
}
