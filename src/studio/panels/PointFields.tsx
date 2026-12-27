/** Exact numbers for the chosen points of a line, and for the piece of line between two of them. */
import { type PathShape, edgeCount, rawEdge, resolvePath } from '@/core/geometry/path';
import { type EdgeKind, edgeKind, nodeIndex } from '@/core/geometry/shape';
import { segLength } from '@/core/geometry/segment';
import { dist, toDeg, toRad } from '@/core/geometry/vec';
import { formatLength } from '@/core/units';
import { Button } from '@/ui/Button';
import { runCommand } from '../commands/table';
import { type PointKind, placePoint, removePoints, setEdge, setEdgeBulge, setEdgeLength, setPointKind, setPointRadius } from '../commands/lines';
import { useDoc, useStudio } from '../state/store';
import { type Shaped, bulgeRadius, shapeOf } from '../tools/points';
import { NumberField, Segmented } from '../ui/controls';
import { Section } from './Properties';

const same = <T,>(values: readonly T[]): T | null => (values.every((v) => v === values[0]) ? values[0] : null);

/** The piece between two neighbouring points, by the index of its first point. */
function chosenEdge(shape: PathShape, picked: readonly number[]): number | null {
  if (picked.length !== 2) return null;
  const [a, b] = [...picked].sort((x, y) => x - y);
  if (b === a + 1) return a;
  return shape.closed && a === 0 && b === shape.nodes.length - 1 ? b : null;
}

function Edge({ shape, edge }: { shape: PathShape; edge: number }) {
  const unit = useDoc().displayUnit;
  const a = shape.nodes[edge];
  const b = shape.nodes[(edge + 1) % shape.nodes.length];
  const kind = edgeKind(shape, edge);
  const chord = dist(a, b);
  const bulge = a.bulge ?? 0;
  const sweep = Math.abs(toDeg(4 * Math.atan(bulge)));
  return (
    <Section title="Between these points">
      <Segmented<EdgeKind> label="Form" value={kind} options={[{ value: 'line', label: 'Straight' }, { value: 'arc', label: 'Arc' }, { value: 'curve', label: 'Free curve' }]} onChange={(k) => setEdge(edge, k)} />
      {kind === 'line' && <NumberField label="Length" value={chord} min={0.1} max={50000} step={10} onChange={(v) => setEdgeLength(edge, v)} />}
      {kind === 'arc' && (
        <>
          <NumberField
            label="Radius" value={bulgeRadius(chord, bulge)} min={chord / 2} max={100000} step={5}
            onChange={(r) => { const root = Math.sqrt(Math.max(0, 4 * r * r - chord * chord)); setEdgeBulge(edge, (Math.sign(bulge) * (Math.abs(bulge) <= 1 ? 2 * r - root : 2 * r + root)) / chord); }}
          />
          <NumberField label="Angle" kind="angle" value={sweep} min={0.5} max={350} step={5} onChange={(v) => setEdgeBulge(edge, Math.sign(bulge) * Math.tan(toRad(v) / 4))} />
          <Button small onClick={() => setEdgeBulge(edge, -bulge)}>Bend the other way</Button>
        </>
      )}
      {kind !== 'line' && <p className="note">{formatLength(segLength(rawEdge(shape, edge)), unit)} along the line</p>}
    </Section>
  );
}

export function PointFields({ element }: { element: Shaped }) {
  const nodes = useStudio((s) => s.nodes);
  const unit = useDoc().displayUnit;
  const shape = shapeOf(element);
  const picked = [...nodes].map((id) => nodeIndex(shape, id)).filter((i) => i >= 0);
  if (picked.length === 0) {
    return <p className="note">{shape.nodes.length} points. Click one to set its place and radius. Double-click the line to add one.</p>;
  }
  const chosen = picked.map((i) => shape.nodes[i]);
  const only = chosen.length === 1 ? chosen[0] : null;
  const isEnd = (i: number): boolean => !shape.closed && (i === 0 || i === shape.nodes.length - 1);
  const inner = picked.filter((i) => !isEnd(i));
  const kinds = inner.map((i): PointKind => { const n = shape.nodes[i]; return n.in || n.out ? 'smooth' : n.radius ? 'rounded' : 'corner'; });
  const corners = resolvePath(shape).corners;
  const got = only ? corners.find((c) => shape.nodes[c.node].id === only.id) : undefined;
  const short = got && got.requested > 0 && got.radius < got.requested - 0.5;
  const edge = chosenEdge(shape, picked);
  return (
    <>
      <Section title={only ? `Point ${picked[0] + 1} of ${shape.nodes.length}` : `${chosen.length} points`}>
        {only && (
          <>
            <NumberField label="x" value={only.x} step={1} onChange={(x) => placePoint(only.id, { x })} />
            <NumberField label="y" value={only.y} step={1} onChange={(y) => placePoint(only.id, { y })} />
          </>
        )}
        {inner.length > 0 && (
          <Segmented<PointKind>
            label="Corner" value={same(kinds)} options={[{ value: 'corner', label: 'Sharp' }, { value: 'rounded', label: 'Rounded' }, { value: 'smooth', label: 'Free curve' }]} onChange={setPointKind}
          />
        )}
        {inner.length > 0 && kinds.every((k) => k !== 'smooth') && (
          <NumberField label="Radius" value={same(inner.map((i) => shape.nodes[i].radius ?? 0))} min={0} max={20000} step={5} onChange={setPointRadius} />
        )}
        {short && <p className="note note-warn">Only {formatLength(got.radius, unit)} fits here, because the straights are too short.</p>}
        <div className="buttons">
          <Button small icon="trash" onClick={removePoints}>Delete point</Button>
          {only && element.type === 'path' && !(isEnd(picked[0])) && <Button small icon="scissors" onClick={() => runCommand('split')}>{shape.closed ? 'Open here' : 'Split here'}</Button>}
        </div>
      </Section>
      {edge !== null && edge < edgeCount(shape) && <Edge shape={shape} edge={edge} />}
    </>
  );
}
