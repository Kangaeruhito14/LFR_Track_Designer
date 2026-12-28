/** The fields for each kind of element. They change one thing, or all selected things of that kind at once. */
import { componentDef } from '@/core/components/catalog';
import { elementBounds } from '@/core/document/bounds';
import { anchorOf, releaseToBoard, transformElement } from '@/core/document/edit';
import { SPAN_HINT, makeMarker } from '@/core/document/make';
import { pathsOf, resolveAnchor, trackPaths } from '@/core/document/paths';
import { DEFAULT_BAND_MM, DEFAULT_DASH, MARKER_PRESETS, PROP_PRESETS } from '@/core/document/presets';
import type {
  ComponentElement, Dash, DimensionElement, ElementOf, ImageElement, InkColor, LineCap, MarkerElement, MarkerKind, PathElement, PropElement, PropKind, SpanElement, TextElement,
  TrackElement, ZoneElement,
} from '@/core/document/types';
import * as B from '@/core/geometry/bounds';
import { mapShape } from '@/core/geometry/path';
import { moveBy } from '@/core/geometry/transform';
import { dist } from '@/core/geometry/vec';
import { countOf, formatDistance, formatLength } from '@/core/units';
import { Button } from '@/ui/Button';
import { placeAlong } from '../commands/lines';
import { runCommand } from '../commands/table';
import { edit, set, useDoc, useStudio, useUnit } from '../state/store';
import { startCalibration } from '../tools/calibrate';
import { ColorField, NumberField, Segmented, Select, TextField, Toggle } from '../ui/controls';
import { CommandButton, Section, change, same } from './parts';

/** What is selected, all of one type. What only makes sense for a single thing is shown for a single thing. */
interface Of<T extends TrackElement> {
  readonly all: readonly T[];
}

const single = <T,>(all: readonly T[]): T | null => (all.length === 1 ? all[0] : null);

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

const Ink = ({ label, value, onChange }: { label: string; value: InkColor | null; onChange: (v: InkColor) => void }) => <ColorField label={label} value={value} choices={useInks()} onChange={onChange} />;

// ── Shared parts ──────────────────────────────────────────────────────────

/** Moves a thing by its top-left corner or its own origin. */
function Position({ element, at }: { element: TrackElement; at: { x: number; y: number } }) {
  const to = (dx: number, dy: number, key: string) => change([element], 'Move', (e) => transformElement(e, moveBy(dx, dy)), key);
  return (
    <>
      <NumberField label="x" value={at.x} step={1} onChange={(x) => to(x - at.x, 0, 'x')} />
      <NumberField label="y" value={at.y} step={1} onChange={(y) => to(0, y - at.y, 'y')} />
    </>
  );
}

function Rotation({ all }: Of<ComponentElement | TextElement | ImageElement>) {
  return <NumberField label="Turned" kind="angle" value={same(all, (e) => e.rotation)} step={5} min={-360} max={360} onChange={(rotation) => change(all, 'Turn', { rotation }, 'rotation')} />;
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

function Place({ all }: Of<MarkerElement | PropElement>) {
  const one = single(all);
  const onBoard = all.flatMap(({ place }) => (place.on === 'board' ? [place] : []));
  if (onBoard.length === 0) {
    const takeOff = () => edit('Take off the line', (doc) => all.reduce((next, e) => releaseToBoard(next, e.id), doc));
    return (
      <Section title="On the line" action={<button type="button" className="link" onClick={takeOff}>Take off</button>}>
        {one && <Along element={one} />}
        <NumberField label="Beside the line" hint="Distance from the middle of the line. Negative is left of the direction of travel" value={same(all, (e) => e.offsetMm)} step={5} min={-5000} max={5000} onChange={(offsetMm) => change(all, 'Move', { offsetMm }, 'offset')} />
      </Section>
    );
  }
  // Some on a line and some beside it have no place in common.
  if (onBoard.length < all.length) return null;
  const turn = (rotation: number) => change(all, 'Turn', (e) => (e.place.on === 'board' ? { ...e, place: { ...e.place, rotation } } : e), 'rotation');
  return (
    <Section title="On the board">
      {one && <Position element={one} at={onBoard[0]} />}
      <NumberField label="Turned" kind="angle" value={same(onBoard, (place) => place.rotation)} step={5} min={-360} max={360} onChange={turn} />
    </Section>
  );
}

const JOINS = [{ value: 'sharp', label: 'Pointed' }, { value: 'round', label: 'Round' }] as const;

/** What drawn lines and ready-made parts have in common: their width, and the outside of their corners. */
export function Stroke({ all }: Of<PathElement | ComponentElement>) {
  const doc = useDoc();
  return (
    <>
      <NumberField label="Line width" value={same(all, (e) => e.widthMm ?? doc.line.widthMm)} min={1} max={500} step={1} onChange={(widthMm) => change(all, 'Change line width', { widthMm }, 'width')} />
      {all.some((e) => e.widthMm !== undefined) && (
        <button type="button" className="link field-side" onClick={() => change(all, 'Change line width', (e) => without(e, 'widthMm'))}>Same as the track</button>
      )}
      <Segmented label="Sharp corners" value={same(all, (e) => e.join)} options={JOINS} onChange={(join) => change(all, 'Change corners', { join })} />
    </>
  );
}

function Dashes({ all }: Of<PathElement | SpanElement>) {
  const of = (e: PathElement | SpanElement): Dash => e.dash ?? DEFAULT_DASH;
  const put = (part: Partial<Dash>, key: string) => change(all, 'Change dashes', (e) => ({ ...e, dash: { ...of(e), ...part } }), key);
  return (
    <>
      <NumberField label="Dash" value={same(all, (e) => of(e).onMm)} min={1} max={5000} step={5} onChange={(onMm) => put({ onMm }, 'dash')} />
      <NumberField label="Space" value={same(all, (e) => of(e).offMm)} min={1} max={5000} step={5} onChange={(offMm) => put({ offMm }, 'space')} />
    </>
  );
}

// ── One component for each kind ───────────────────────────────────────────

const CAPS = [{ value: 'flat', label: 'Flat' }, { value: 'square', label: 'Longer' }, { value: 'round', label: 'Round' }] as const;

function Line({ all }: Of<PathElement>) {
  const points = useStudio((s) => s.tool === 'points');
  const { widthMm } = useDoc().line;
  const one = single(all);
  const open = all.filter((e) => !e.shape.closed);
  const length = all.reduce((sum, e) => sum + (pathsOf(e, widthMm)[0]?.path.length ?? 0), 0);
  const about = one ? `${one.shape.closed ? 'a closed lap' : 'open'}, ${countOf(one.shape.nodes.length, 'point')}` : 'all together';
  return (
    <>
      <Section title={one ? 'Line' : 'Lines'}>
        <p className="note">{formatDistance(length)}, {about}</p>
        <Stroke all={all} />
        {open.length > 0 && <Segmented<LineCap> label="Line ends" value={same(open, (e) => e.cap)} options={CAPS} onChange={(cap) => change(open, 'Change ends', { cap })} />}
        <Toggle
          label="Dashed all along" checked={same(all, (e) => e.dash !== undefined)}
          onChange={(on) => change(all, 'Change dashes', (e) => (on ? { ...e, dash: e.dash ?? DEFAULT_DASH } : without(e, 'dash')))}
        />
        {all.every((e) => e.dash) && <Dashes all={all} />}
      </Section>
      <div className="buttons group">
        {one && !points && <Button small icon="points" onClick={() => set({ tool: 'points' })}>Edit points</Button>}
        {!one && <CommandButton id="join" />}
        <CommandButton id="round" /><CommandButton id="reverse" />{open.length > 0 && <CommandButton id="close" />}
      </div>
    </>
  );
}

const PARAM_KIND = { mm: 'length', deg: 'angle', '%': 'percent', '': 'count' } as const;

function Shape({ all }: Of<ComponentElement>) {
  const { widthMm } = useDoc().line;
  const one = single(all);
  // Different shapes have different numbers, but all of them can be turned, mirrored and drawn wider.
  const kind = same(all, (e) => e.kind);
  const def = kind === null ? null : componentDef(kind);
  if (def === undefined) return <p className="note note-warn">This shape comes from a newer version and cannot be drawn here.</p>;
  const length = all.reduce((sum, e) => sum + pathsOf(e, widthMm).reduce((s, p) => s + p.path.length, 0), 0);
  return (
    <>
      {def && (
        <Section title={def.label}>
          {one && <p className="note">{def.about}</p>}
          {def.params.map((p) => (
            <NumberField
              key={p.key} label={p.label} kind={PARAM_KIND[p.unit]} value={same(all, (e) => e.params[p.key] ?? p.initial)} min={p.min} max={p.max} step={p.step}
              onChange={(v) => change(all, `Change ${p.label.toLowerCase()}`, (e) => ({ ...e, params: { ...e.params, [p.key]: v } }), p.key)}
            />
          ))}
          <p className="note">{formatDistance(length)} of line{one ? '' : ', all together'}</p>
        </Section>
      )}
      <Section title="Place">
        {one && <Position element={one} at={one} />}
        <Rotation all={all} />
        <Toggle label="Mirrored" checked={same(all, (e) => e.mirrored)} onChange={(mirrored) => change(all, 'Mirror', { mirrored })} />
      </Section>
      <Section title="Line"><Stroke all={all} /></Section>
      <div className="buttons group"><CommandButton id="convert" /></div>
    </>
  );
}

function Span({ all }: Of<SpanElement>) {
  const doc = useDoc();
  const one = single(all);
  const kind = same(all, (e) => e.kind);
  return (
    <Section title={one ? 'Stretch of line' : 'Stretches of line'}>
      {kind && <p className="note">{SPAN_HINT[kind]}.</p>}
      <NumberField label="Length" value={same(all, (e) => e.lengthMm)} min={1} max={50000} step={10} onChange={(lengthMm) => change(all, 'Change length', { lengthMm }, 'length')} />
      {one && <Along element={one} />}
      {kind === 'dash' && <Dashes all={all} />}
      {kind === 'invert' && <NumberField label="Width of the block" value={same(all, (e) => e.bandMm ?? DEFAULT_BAND_MM)} min={1} max={5000} step={10} onChange={(bandMm) => change(all, 'Change block', { bandMm }, 'band')} />}
      {kind === 'width' && <NumberField label="Line width" value={same(all, (e) => e.widthMm ?? doc.line.widthMm)} min={1} max={500} step={1} onChange={(widthMm) => change(all, 'Change line width', { widthMm }, 'width')} />}
    </Section>
  );
}

const LOOKS = [{ value: 'box', label: 'Block' }, { value: 'ring', label: 'Frame' }, { value: 'arrow', label: 'Arrow' }] as const;

function Marker({ all }: Of<MarkerElement>) {
  const doc = useDoc();
  const kinds = (Object.keys(MARKER_PRESETS) as MarkerKind[]).map((k) => ({ value: k, label: MARKER_PRESETS[k].name }));
  const become = (kind: MarkerKind) => change(all, 'Change marker', (e) => {
    const { id: _id, layerId: _layer, ...look } = makeMarker(doc, kind, e.place);
    const { label: _label, ...rest } = e;
    return { ...rest, ...look, ...(e.reversed ? { reversed: true } : {}) };
  });
  const label = same(all, (e) => e.label ?? '');
  return (
    <>
      <Section title={all.length === 1 ? 'Marker' : 'Markers'}>
        <Select label="Kind" wide value={same(all, (e) => e.kind)} options={kinds} onChange={become} />
        <TextField live label="Label" name="label" value={label ?? ''} placeholder={label === null ? 'Mixed' : 'None'} maxLength={60} onChange={(v) => change(all, 'Change label', (e) => (v ? { ...e, label: v } : without(e, 'label')), 'label')} />
        <Segmented label="Look" value={same(all, (e) => e.look)} options={LOOKS} onChange={(look) => change(all, 'Change look', { look })} />
        <NumberField label="Along the line" value={same(all, (e) => e.alongMm)} min={1} max={5000} step={5} onChange={(alongMm) => change(all, 'Resize', { alongMm }, 'along')} />
        <NumberField label="Across the line" value={same(all, (e) => e.acrossMm)} min={1} max={5000} step={5} onChange={(acrossMm) => change(all, 'Resize', { acrossMm }, 'across')} />
        <Ink label="Colour" value={same(all, (e) => e.color)} onChange={(color) => change(all, 'Change colour', { color }, 'color')} />
        {all.every((e) => e.place.on === 'path') && (
          <Toggle label="Robot travels the other way" hint="Against the direction the line was drawn in" checked={same(all, (e) => e.reversed ?? false)} onChange={(on) => change(all, 'Turn round', (e) => (on ? { ...e, reversed: true } : without(e, 'reversed')))} />
        )}
      </Section>
      <Place all={all} />
    </>
  );
}

function Prop({ all }: Of<PropElement>) {
  const kinds = (Object.keys(PROP_PRESETS) as PropKind[]).map((k) => ({ value: k, label: PROP_PRESETS[k].name }));
  return (
    <>
      <Section title={all.length === 1 ? 'Object' : 'Objects'}>
        <Select label="Kind" wide value={same(all, (e) => e.kind)} options={kinds} onChange={(kind) => change(all, 'Change object', { kind })} />
        <NumberField label="Along the line" value={same(all, (e) => e.alongMm)} min={1} max={10000} step={10} onChange={(alongMm) => change(all, 'Resize', { alongMm }, 'along')} />
        <NumberField label="Across the line" value={same(all, (e) => e.acrossMm)} min={1} max={10000} step={10} onChange={(acrossMm) => change(all, 'Resize', { acrossMm }, 'across')} />
        <NumberField label="Height" value={same(all, (e) => e.heightMm)} min={0} max={5000} step={10} onChange={(heightMm) => change(all, 'Resize', { heightMm }, 'height')} />
        <p className="note">Objects stand on the mat and do not print. Small corner marks show where they go.</p>
      </Section>
      <Place all={all} />
    </>
  );
}

/** Where an area is and how large. */
function AreaSize({ element }: { element: ZoneElement }) {
  const box = elementBounds(useDoc(), element);
  const stretch = (w: number, h: number, key: string) => {
    const [kx, ky] = [w / Math.max(B.width(box), 1e-6), h / Math.max(B.height(box), 1e-6)];
    change([element], 'Resize', (e) => ({ ...e, outline: mapShape(e.outline, (p) => ({ x: box.minX + (p.x - box.minX) * kx, y: box.minY + (p.y - box.minY) * ky })) }), key);
  };
  // An arc stretched in one direction is no longer an arc.
  const round = element.outline.nodes.some((n) => n.bulge);
  return (
    <>
      <Position element={element} at={{ x: box.minX, y: box.minY }} />
      {!round && (
        <>
          <NumberField label="Width" value={B.width(box)} min={1} max={50000} step={10} onChange={(w) => stretch(w, B.height(box), 'w')} />
          <NumberField label="Height" value={B.height(box)} min={1} max={50000} step={10} onChange={(h) => stretch(B.width(box), h, 'h')} />
        </>
      )}
    </>
  );
}

function Area({ all }: Of<ZoneElement>) {
  const one = single(all);
  return (
    <Section title={one ? 'Area' : 'Areas'} action={one && <button type="button" className="link" onClick={() => set({ tool: 'points' })}>Edit points</button>}>
      {one && <AreaSize element={one} />}
      <Ink label="Colour" value={same(all, (e) => e.fill)} onChange={(fill) => change(all, 'Change colour', { fill }, 'fill')} />
      <Toggle label="Lines inside turn light" hint="They take the colour of the board" checked={same(all, (e) => e.flipsLine)} onChange={(flipsLine) => change(all, 'Change area', { flipsLine })} />
    </Section>
  );
}

const ALIGNS = [{ value: 'start', label: 'Left' }, { value: 'middle', label: 'Centre' }, { value: 'end', label: 'Right' }] as const;

function Words({ all }: Of<TextElement>) {
  const one = single(all);
  return (
    <>
      <Section title={one ? 'Text' : 'Texts'}>
        {one && <TextField live label="Text" name="text" lines={3} maxLength={2000} value={one.text} onChange={(text) => { if (text.trim()) change(all, 'Change text', { text }, 'text'); }} />}
        <NumberField label="Size" value={same(all, (e) => e.sizeMm)} min={1} max={5000} step={5} onChange={(sizeMm) => change(all, 'Resize', { sizeMm }, 'size')} />
        <Toggle label="Bold" checked={same(all, (e) => e.bold)} onChange={(bold) => change(all, 'Change text', { bold })} />
        <Segmented label="Align" value={same(all, (e) => e.align)} options={ALIGNS} onChange={(align) => change(all, 'Change text', { align })} />
        <Ink label="Colour" value={same(all, (e) => e.color)} onChange={(color) => change(all, 'Change colour', { color }, 'color')} />
      </Section>
      <Section title="Place">{one && <Position element={one} at={one} />}<Rotation all={all} /></Section>
    </>
  );
}

function PictureSize({ element }: { element: ImageElement }) {
  const layer = useDoc().layers.find((l) => l.id === element.layerId);
  const size = (k: number, key: string) => change([element], 'Resize', { widthMm: element.widthMm * k, heightMm: element.heightMm * k }, key);
  return (
    <>
      <p className="note">{layer?.prints ? 'Prints with the track.' : 'For tracing. It does not print, because its layer does not.'}</p>
      <NumberField label="Width" value={element.widthMm} min={1} max={50000} step={10} onChange={(w) => size(w / element.widthMm, 'w')} />
      <NumberField label="Height" value={element.heightMm} min={1} max={50000} step={10} onChange={(h) => size(h / element.heightMm, 'h')} />
    </>
  );
}

function Picture({ all }: Of<ImageElement>) {
  const one = single(all);
  return (
    <>
      <Section title={one ? 'Picture' : 'Pictures'}>
        {one && <PictureSize element={one} />}
        <NumberField label="Opacity" kind="percent" value={same(all, (e) => Math.round(e.opacity * 100))} min={5} max={100} step={5} onChange={(v) => change(all, 'Change opacity', { opacity: v / 100 }, 'opacity')} />
        {one && <div className="buttons"><Button small icon="measure" onClick={() => startCalibration(one.id)}>Set scale from a known length</Button></div>}
      </Section>
      <Section title="Place">
        {one && <Position element={one} at={one} />}
        <Rotation all={all} />
        <Toggle label="Mirrored" checked={same(all, (e) => e.mirrored ?? false)} onChange={(mirrored) => change(all, 'Mirror', { mirrored })} />
      </Section>
      <div className="buttons group"><Button small icon="lock" onClick={() => runCommand('lock')}>Lock while tracing</Button></div>
    </>
  );
}

function Dimension({ all }: Of<DimensionElement>) {
  const unit = useUnit();
  const one = single(all);
  return (
    <Section title={one ? 'Measurement' : 'Measurements'}>
      {one && <p className="note"><b>{formatLength(dist(one.a, one.b), unit)}</b> from point to point. {formatLength(Math.abs(one.b.x - one.a.x), unit)} across, {formatLength(Math.abs(one.b.y - one.a.y), unit)} down.</p>}
      <NumberField label="Shown beside" value={same(all, (e) => e.offsetMm)} min={-5000} max={5000} step={10} onChange={(offsetMm) => change(all, 'Change measurement', { offsetMm }, 'offset')} />
    </Section>
  );
}

const FIELDS: { readonly [T in TrackElement['type']]: (props: Of<ElementOf<T>>) => React.ReactNode } = {
  path: Line, component: Shape, span: Span, marker: Marker, prop: Prop, zone: Area, text: Words, image: Picture, dimension: Dimension,
};

/** For one thing, or for several of the same type. */
export function ElementFields({ all }: Of<TrackElement>) {
  const Fields = FIELDS[all[0].type] as (props: Of<TrackElement>) => React.ReactNode;
  // Another selection gets fresh fields, so nothing that is half typed lands in the wrong place.
  return <Fields key={all.map((e) => e.id).join(' ')} all={all} />;
}
