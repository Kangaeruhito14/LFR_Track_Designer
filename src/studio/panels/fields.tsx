/** The fields for each kind of element. */
import { componentDef } from '@/core/components/catalog';
import { elementBounds } from '@/core/document/bounds';
import { anchorOf, releaseToBoard, transformElement } from '@/core/document/edit';
import { SPAN_HINT, makeMarker } from '@/core/document/make';
import { pathsOf, resolveAnchor, trackPaths } from '@/core/document/paths';
import { MARKER_PRESETS, PROP_PRESETS } from '@/core/document/presets';
import type {
  ComponentElement, DimensionElement, ElementOf, ImageElement, InkColor, LineCap, MarkerElement, MarkerKind, PathElement, PropElement, PropKind, SpanElement, TextElement, TrackElement,
  ZoneElement,
} from '@/core/document/types';
import * as B from '@/core/geometry/bounds';
import { mapShape } from '@/core/geometry/path';
import { moveBy } from '@/core/geometry/transform';
import { dist } from '@/core/geometry/vec';
import { DEFAULT_BAND_MM, DEFAULT_DASH } from '@/core/scene/ink';
import { countOf, formatDistance, formatLength } from '@/core/units';
import { Button } from '@/ui/Button';
import { placeAlong } from '../commands/lines';
import { runCommand } from '../commands/table';
import { currentDoc, edit, set, useDoc, useStudio } from '../state/store';
import { startCalibration } from '../tools/calibrate';
import { ColorField, NumberField, Segmented, Select, TextField, Toggle } from '../ui/controls';
import { CommandButton, Section, change } from './Properties';

/** Removes an optional field, so that the document's own value applies again. */
function without<T extends TrackElement>(e: T, key: string): TrackElement {
  const { [key]: _, ...rest } = e as unknown as Record<string, unknown>;
  return rest as unknown as TrackElement;
}

function useInks() {
  const doc = useDoc();
  return [
    { value: 'line', color: doc.line.color, name: 'Like the line' }, { value: 'board', color: doc.board.color, name: 'Like the board' }, { value: '#00a651', color: '#00a651', name: 'Green' },
    { value: '#d0021b', color: '#d0021b', name: 'Red' }, { value: '#0057b8', color: '#0057b8', name: 'Blue' }, { value: '#c0c0c0', color: '#c0c0c0', name: 'Silver' },
  ];
}

const Ink = ({ label, value, onChange }: { label: string; value: InkColor; onChange: (v: InkColor) => void }) => <ColorField label={label} value={value} choices={useInks()} onChange={onChange} />;

// ── Shared parts ──────────────────────────────────────────────────────────

/** Moves a thing by its top-left corner or its own origin. */
function Position({ element, at }: { element: TrackElement; at: { x: number; y: number } }) {
  const to = (dx: number, dy: number, key: string) => change(element, 'Move', (e) => transformElement(e, moveBy(dx, dy)), key);
  return (
    <>
      <NumberField label="x" value={at.x} step={1} onChange={(x) => to(x - at.x, 0, 'x')} />
      <NumberField label="y" value={at.y} step={1} onChange={(y) => to(0, y - at.y, 'y')} />
    </>
  );
}

function Rotation({ element }: { element: TrackElement & { readonly rotation: number } }) {
  return <NumberField label="Turned" kind="angle" value={element.rotation} step={5} min={-360} max={360} onChange={(rotation) => change(element, 'Turn', { rotation } as Partial<typeof element>, 'rotation')} />;
}

/** Where on its line something sits. */
function Along({ element }: { element: SpanElement | MarkerElement | PropElement }) {
  const doc = useDoc();
  const at = anchorOf(element);
  const here = at && resolveAnchor(doc, at);
  if (!here) return null;
  const lines = trackPaths(doc);
  return (
    <>
      <NumberField
        label="From line start" value={here.s} min={0} max={here.path.path.length} step={10}
        onChange={(s) => edit('Move', (d) => placeAlong(d, element.id, here.path.id, s), { merge: `${element.id} along` })}
      />
      {lines.length > 1 && <p className="note">Drag it to another line to move it there.</p>}
    </>
  );
}

function Place({ element }: { element: MarkerElement | PropElement }) {
  const { place } = element;
  if (place.on === 'path') {
    return (
      <Section title="On the line" action={<button type="button" className="link" onClick={() => edit('Take off the line', releaseToBoard(currentDoc(), element.id))}>Take off</button>}>
        <Along element={element} />
        <NumberField label="Beside the line" hint="Distance from the middle of the line. Negative is left of the direction of travel" value={element.offsetMm} step={5} min={-5000} max={5000} onChange={(offsetMm) => change(element, 'Move', { offsetMm }, 'offset')} />
      </Section>
    );
  }
  return (
    <Section title="On the board">
      <Position element={element} at={place} />
      <NumberField label="Turned" kind="angle" value={place.rotation} step={5} min={-360} max={360} onChange={(rotation) => change(element, 'Turn', { place: { ...place, rotation } }, 'rotation')} />
    </Section>
  );
}

/** Line width, or the document's when it has none of its own. */
function Width({ element }: { element: PathElement | ComponentElement }) {
  const doc = useDoc();
  const own = element.widthMm !== undefined;
  return (
    <>
      <NumberField label="Line width" value={element.widthMm ?? doc.line.widthMm} min={1} max={500} step={1} onChange={(widthMm) => change(element, 'Change line width', { widthMm }, 'width')} />
      {own && <button type="button" className="link field-side" onClick={() => change(element, 'Change line width', (e) => without(e, 'widthMm'))}>Same as the track</button>}
    </>
  );
}

const JOINS = [{ value: 'sharp', label: 'Pointed' }, { value: 'round', label: 'Round' }] as const;

// ── One component for each kind ───────────────────────────────────────────

function Line({ element }: { element: PathElement }) {
  const points = useStudio((s) => s.tool === 'points');
  const [path] = pathsOf(element, useDoc().line.widthMm);
  const CAPS = [{ value: 'flat', label: 'Flat' }, { value: 'square', label: 'Longer' }, { value: 'round', label: 'Round' }] as const;
  return (
    <>
      <Section title="Line">
        <p className="note">{formatDistance(path?.path.length ?? 0)}, {element.shape.closed ? 'a closed lap' : 'open'}, {countOf(element.shape.nodes.length, 'point')}</p>
        <Width element={element} />
        <Segmented label="Sharp corners" value={element.join} options={JOINS} onChange={(join) => change(element, 'Change corners', { join })} />
        {!element.shape.closed && <Segmented<LineCap> label="Line ends" value={element.cap} options={CAPS} onChange={(cap) => change(element, 'Change ends', { cap })} />}
        <Toggle label="Dashed all along" checked={element.dash !== undefined} onChange={(on) => change(element, 'Change dashes', (e) => (on ? { ...e, dash: DEFAULT_DASH } : without(e, 'dash')))} />
        {element.dash && <Dashes value={element.dash} onChange={(dash) => change(element, 'Change dashes', { dash }, 'dash')} />}
      </Section>
      <div className="buttons group">
        {!points && <Button small icon="points" onClick={() => set({ tool: 'points' })}>Edit points</Button>}
        <CommandButton id="round" /><CommandButton id="reverse" />{!element.shape.closed && <CommandButton id="close" />}
      </div>
    </>
  );
}

function Dashes({ value, onChange }: { value: { onMm: number; offMm: number }; onChange: (v: { onMm: number; offMm: number }) => void }) {
  return (
    <>
      <NumberField label="Dash" value={value.onMm} min={1} max={5000} step={5} onChange={(onMm) => onChange({ ...value, onMm })} />
      <NumberField label="Space" value={value.offMm} min={1} max={5000} step={5} onChange={(offMm) => onChange({ ...value, offMm })} />
    </>
  );
}

const PARAM_KIND = { mm: 'length', deg: 'angle', '%': 'percent', '': 'count' } as const;

function Shape({ element }: { element: ComponentElement }) {
  const doc = useDoc();
  const def = componentDef(element.kind);
  if (!def) return <p className="note note-warn">This shape comes from a newer version and cannot be drawn here.</p>;
  const length = pathsOf(element, doc.line.widthMm).reduce((sum, p) => sum + p.path.length, 0);
  return (
    <>
      <Section title={def.label}>
        <p className="note">{def.about}</p>
        {def.params.map((p) => (
          <NumberField
            key={p.key} label={p.label} kind={PARAM_KIND[p.unit]} value={element.params[p.key] ?? p.initial} min={p.min} max={p.max} step={p.step}
            onChange={(v) => change(element, `Change ${p.label.toLowerCase()}`, { params: { ...element.params, [p.key]: v } }, p.key)}
          />
        ))}
        <p className="note">{formatDistance(length)} of line</p>
      </Section>
      <Section title="Place">
        <Position element={element} at={element} />
        <Rotation element={element} />
        <Toggle label="Mirrored" checked={element.mirrored} onChange={(mirrored) => change(element, 'Mirror', { mirrored })} />
      </Section>
      <Section title="Line">
        <Width element={element} />
        <Segmented label="Sharp corners" value={element.join} options={JOINS} onChange={(join) => change(element, 'Change corners', { join })} />
      </Section>
      <div className="buttons group"><CommandButton id="convert" /></div>
    </>
  );
}

function Span({ element }: { element: SpanElement }) {
  const doc = useDoc();
  return (
    <Section title="Stretch of line">
      <p className="note">{SPAN_HINT[element.kind]}.</p>
      <NumberField label="Length" value={element.lengthMm} min={1} max={50000} step={10} onChange={(lengthMm) => change(element, 'Change length', { lengthMm }, 'length')} />
      <Along element={element} />
      {element.kind === 'dash' && <Dashes value={element.dash ?? DEFAULT_DASH} onChange={(dash) => change(element, 'Change dashes', { dash }, 'dash')} />}
      {element.kind === 'invert' && <NumberField label="Width of the block" value={element.bandMm ?? DEFAULT_BAND_MM} min={1} max={5000} step={10} onChange={(bandMm) => change(element, 'Change block', { bandMm }, 'band')} />}
      {element.kind === 'width' && <NumberField label="Line width" value={element.widthMm ?? doc.line.widthMm} min={1} max={500} step={1} onChange={(widthMm) => change(element, 'Change line width', { widthMm }, 'width')} />}
    </Section>
  );
}

function Marker({ element }: { element: MarkerElement }) {
  const doc = useDoc();
  const kinds = (Object.keys(MARKER_PRESETS) as MarkerKind[]).map((k) => ({ value: k, label: MARKER_PRESETS[k].name }));
  const become = (kind: MarkerKind) => change(element, 'Change marker', (e) => {
    const { id: _id, layerId: _layer, ...look } = makeMarker(doc, kind, e.place);
    const { label: _label, ...rest } = e;
    return { ...rest, ...look, ...(e.reversed ? { reversed: true } : {}) };
  });
  return (
    <>
      <Section title="Marker">
        <Select label="Kind" wide value={element.kind} options={kinds} onChange={become} />
        <TextField live label="Label" name="label" value={element.label ?? ''} placeholder="None" maxLength={60} onChange={(v) => change(element, 'Change label', (e) => (v ? { ...e, label: v } : without(e, 'label')), 'label')} />
        <Segmented label="Look" value={element.look} options={[{ value: 'box', label: 'Block' }, { value: 'ring', label: 'Frame' }, { value: 'arrow', label: 'Arrow' }]} onChange={(look) => change(element, 'Change look', { look })} />
        <NumberField label="Along the line" value={element.alongMm} min={1} max={5000} step={5} onChange={(alongMm) => change(element, 'Resize', { alongMm }, 'along')} />
        <NumberField label="Across the line" value={element.acrossMm} min={1} max={5000} step={5} onChange={(acrossMm) => change(element, 'Resize', { acrossMm }, 'across')} />
        <Ink label="Colour" value={element.color} onChange={(color) => change(element, 'Change colour', { color }, 'color')} />
        {element.place.on === 'path' && (
          <Toggle label="Robot travels the other way" hint="Against the direction the line was drawn in" checked={element.reversed ?? false} onChange={(on) => change(element, 'Turn round', (e) => (on ? { ...e, reversed: true } : without(e, 'reversed')))} />
        )}
      </Section>
      <Place element={element} />
    </>
  );
}

function Prop({ element }: { element: PropElement }) {
  const kinds = (Object.keys(PROP_PRESETS) as PropKind[]).map((k) => ({ value: k, label: PROP_PRESETS[k].name }));
  return (
    <>
      <Section title="Object">
        <Select label="Kind" wide value={element.kind} options={kinds} onChange={(kind) => change(element, 'Change object', { kind })} />
        <NumberField label="Along the line" value={element.alongMm} min={1} max={10000} step={10} onChange={(alongMm) => change(element, 'Resize', { alongMm }, 'along')} />
        <NumberField label="Across the line" value={element.acrossMm} min={1} max={10000} step={10} onChange={(acrossMm) => change(element, 'Resize', { acrossMm }, 'across')} />
        <NumberField label="Height" value={element.heightMm} min={0} max={5000} step={10} onChange={(heightMm) => change(element, 'Resize', { heightMm }, 'height')} />
        <p className="note">Objects stand on the mat and do not print. Small corner marks show where they go.</p>
      </Section>
      <Place element={element} />
    </>
  );
}

function Area({ element }: { element: ZoneElement }) {
  const doc = useDoc();
  const box = elementBounds(doc, element);
  const stretch = (w: number, h: number, key: string) => {
    const [kx, ky] = [w / Math.max(B.width(box), 1e-6), h / Math.max(B.height(box), 1e-6)];
    change(element, 'Resize', (e) => (e.type === 'zone' ? { ...e, outline: mapShape(e.outline, (p) => ({ x: box.minX + (p.x - box.minX) * kx, y: box.minY + (p.y - box.minY) * ky })) } : e), key);
  };
  // An arc stretched in one direction is no longer an arc.
  const round = element.outline.nodes.some((n) => n.bulge);
  return (
    <Section title="Area" action={<button type="button" className="link" onClick={() => set({ tool: 'points' })}>Edit points</button>}>
      <Position element={element} at={{ x: box.minX, y: box.minY }} />
      {!round && (
        <>
          <NumberField label="Width" value={B.width(box)} min={1} max={50000} step={10} onChange={(w) => stretch(w, B.height(box), 'w')} />
          <NumberField label="Height" value={B.height(box)} min={1} max={50000} step={10} onChange={(h) => stretch(B.width(box), h, 'h')} />
        </>
      )}
      <Ink label="Colour" value={element.fill} onChange={(fill) => change(element, 'Change colour', { fill }, 'fill')} />
      <Toggle label="Lines inside turn light" hint="They take the colour of the board" checked={element.flipsLine} onChange={(flipsLine) => change(element, 'Change area', { flipsLine })} />
    </Section>
  );
}

function Words({ element }: { element: TextElement }) {
  return (
    <>
      <Section title="Text">
        <TextField live label="Text" name="text" lines={3} maxLength={2000} value={element.text} onChange={(text) => { if (text.trim()) change(element, 'Change text', { text }, 'text'); }} />
        <NumberField label="Size" value={element.sizeMm} min={1} max={5000} step={5} onChange={(sizeMm) => change(element, 'Resize', { sizeMm }, 'size')} />
        <Toggle label="Bold" checked={element.bold} onChange={(bold) => change(element, 'Change text', { bold })} />
        <Segmented label="Align" value={element.align} options={[{ value: 'start', label: 'Left' }, { value: 'middle', label: 'Centre' }, { value: 'end', label: 'Right' }]} onChange={(align) => change(element, 'Change text', { align })} />
        <Ink label="Colour" value={element.color} onChange={(color) => change(element, 'Change colour', { color }, 'color')} />
      </Section>
      <Section title="Place"><Position element={element} at={element} /><Rotation element={element} /></Section>
    </>
  );
}

function Picture({ element }: { element: ImageElement }) {
  const layer = useDoc().layers.find((l) => l.id === element.layerId);
  const size = (k: number, key: string) => change(element, 'Resize', { widthMm: element.widthMm * k, heightMm: element.heightMm * k }, key);
  return (
    <>
      <Section title="Picture">
        <p className="note">{layer?.prints ? 'Prints with the track.' : 'For tracing. It does not print, because its layer does not.'}</p>
        <NumberField label="Width" value={element.widthMm} min={1} max={50000} step={10} onChange={(w) => size(w / element.widthMm, 'w')} />
        <NumberField label="Height" value={element.heightMm} min={1} max={50000} step={10} onChange={(h) => size(h / element.heightMm, 'h')} />
        <NumberField label="Opacity" kind="percent" value={Math.round(element.opacity * 100)} min={5} max={100} step={5} onChange={(v) => change(element, 'Change opacity', { opacity: v / 100 }, 'opacity')} />
        <div className="buttons"><Button small icon="measure" onClick={() => startCalibration(element.id)}>Set scale from a known length</Button></div>
      </Section>
      <Section title="Place"><Position element={element} at={element} /><Rotation element={element} /></Section>
      <div className="buttons group"><Button small icon="lock" onClick={() => runCommand('lock')}>Lock while tracing</Button></div>
    </>
  );
}

function Dimension({ element }: { element: DimensionElement }) {
  const unit = useDoc().displayUnit;
  return (
    <Section title="Measurement">
      <p className="note"><b>{formatLength(dist(element.a, element.b), unit)}</b> from point to point. {formatLength(Math.abs(element.b.x - element.a.x), unit)} across, {formatLength(Math.abs(element.b.y - element.a.y), unit)} down.</p>
      <NumberField label="Shown beside" value={element.offsetMm} min={-5000} max={5000} step={10} onChange={(offsetMm) => change(element, 'Change measurement', { offsetMm }, 'offset')} />
    </Section>
  );
}

const FIELDS: { readonly [T in TrackElement['type']]: (props: { element: ElementOf<T> }) => React.ReactNode } = {
  path: Line, component: Shape, span: Span, marker: Marker, prop: Prop, zone: Area, text: Words, image: Picture, dimension: Dimension,
};

export function ElementFields({ element }: { element: TrackElement }) {
  const Fields = FIELDS[element.type] as (props: { element: TrackElement }) => React.ReactNode;
  return <Fields key={element.id} element={element} />;
}
