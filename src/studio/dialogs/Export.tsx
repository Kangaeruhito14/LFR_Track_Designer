/** One file for another program, or for a print shop. */
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { DEFAULT_PRINT } from '@/core/print/options';
import { planPrint } from '@/core/print/plan';
import { buildScene, hasObjects } from '@/core/scene/build';
import { formatLength } from '@/core/units';
import { MOST_PIXELS, pngSize } from '@/platform/png';
import { Button } from '@/ui/Button';
import { downloadTrack } from '../commands/files';
import { downloadDxf, downloadPdf, downloadPng, downloadRoute, downloadSvg } from '../commands/output';
import { openDialog, useDoc } from '../state/store';
import { NumberField, Segmented, Select, Toggle } from '../ui/controls';
import { Dialog, closeDialog } from '../ui/Dialog';

type Format = 'pdf' | 'svg' | 'png' | 'dxf' | 'csv' | 'track';

const FORMATS: readonly { readonly id: Format; readonly name: string; readonly for: string }[] = [
  { id: 'pdf', name: 'PDF', for: 'For a print shop. One page at true size.' },
  { id: 'svg', name: 'SVG', for: 'For Illustrator, Inkscape and Figma. Opens at true size.' },
  { id: 'png', name: 'PNG', for: 'A picture for posters, chats and simulators.' },
  { id: 'dxf', name: 'DXF', for: 'For vinyl cutters, laser cutters and CAD.' },
  { id: 'csv', name: 'Route table', for: 'Distance, position, heading and curvature along the route, for programming a robot.' },
  { id: 'track', name: 'Track file', for: 'Opens here again on any computer, with everything still editable.' },
];

export function Export() {
  const doc = useDoc();
  const [format, setFormat] = useState<Format>('pdf');
  const [bleedMm, setBleed] = useState(0);
  const [cuttingMarks, setCuttingMarks] = useState(false);
  const [transparent, setTransparent] = useState(false);
  const [placementMarks, setPlacementMarks] = useState(false);
  const [dpi, setDpi] = useState(150);
  const [filled, setFilled] = useState(false);
  const [dxfLines, setDxfLines] = useState<'outline' | 'middle'>('outline');
  const [straight, setStraight] = useState(false);
  const [stepMm, setStep] = useState(10);
  const [share, setShare] = useState<number | null>(null);
  const stop = useRef(false);

  const scene = useMemo(() => buildScene(doc, { print: true }), [doc]);
  const px = pngSize(scene, dpi);
  const objects = hasObjects(doc);
  const tooLarge = format === 'png' && px.width * px.height > MOST_PIXELS;
  const size = ({ widthMm, heightMm }: { widthMm: number; heightMm: number }) => `${formatLength(widthMm, doc.displayUnit)} × ${formatLength(heightMm, doc.displayUnit)}`;
  const { pages: sheet } = planPrint(doc, scene, { ...DEFAULT_PRINT, layout: 'sheet', bleedMm, cuttingMarks });

  const make = async (): Promise<void> => {
    stop.current = false;
    const job = { onProgress: setShare, stopped: () => stop.current };
    let ok = true;
    if (format === 'svg') ok = downloadSvg(doc, { outlines: filled, transparent, placementMarks });
    else if (format === 'dxf') ok = downloadDxf(doc, { outlines: dxfLines === 'outline', straight });
    else if (format === 'track') downloadTrack();
    else if (format === 'csv') ok = downloadRoute(doc, stepMm);
    else {
      setShare(0);
      const printed = buildScene(doc, { print: true, placementMarks });
      ok = format === 'png' ? await downloadPng(doc, printed, { dpi, transparent }, job)
        : await downloadPdf(doc, sheet, undefined, printed, job);
      setShare(null);
    }
    if (ok) closeDialog();
  };

  const OPTIONS: Readonly<Record<Format, ReactNode>> = {
    pdf: (
      <>
        <p className="note">Page size {size(sheet[0])}. Ask the shop to print it at 100 %, without scaling.</p>
        <NumberField label="Bleed on every side" value={bleedMm} min={0} max={200} step={5} onChange={setBleed} />
        <Toggle label="Cutting marks" hint="Outside the corners, so the page gets larger" checked={cuttingMarks} onChange={setCuttingMarks} />
        {objects && <Toggle label="Marks where objects go" hint="Thin grey corners for obstacles, bridges and ramps" checked={placementMarks} onChange={setPlacementMarks} />}
      </>
    ),
    svg: (
      <>
        <p className="note">
          Drawn at {size(doc.board)}. {filled ? 'Every colour is one filled shape, so the width stays right in every program. Text stays text.' : 'Lines stay lines, with their true width, and can still be changed.'}
        </p>
        <Toggle label="Lines as filled shapes" hint="For cutters, and for programs that lose the width of a line" checked={filled} onChange={setFilled} />
        <Toggle label="Leave the board colour out" checked={transparent} onChange={setTransparent} />
        {objects && <Toggle label="Marks where objects go" checked={placementMarks} onChange={setPlacementMarks} />}
      </>
    ),
    png: (
      <>
        <Select label="Resolution" wide value={String(dpi)} options={[{ value: '25.4', label: '1 pixel per mm' }, { value: '72', label: '72 dpi' }, { value: '150', label: '150 dpi, for printing' }, { value: '300', label: '300 dpi, very fine' }]} onChange={(v) => setDpi(Number(v))} />
        <p className={tooLarge ? 'note note-warn' : 'note'}>{px.width.toLocaleString()} × {px.height.toLocaleString()} pixels{tooLarge ? '. That is too large for a picture. Choose a lower resolution, or PDF.' : ''}</p>
        <Toggle label="Transparent instead of the board colour" checked={transparent} onChange={setTransparent} />
        {objects && <Toggle label="Marks where objects go" checked={placementMarks} onChange={setPlacementMarks} />}
      </>
    ),
    dxf: (
      <>
        <Segmented
          label="Lines as" value={dxfLines} onChange={setDxfLines}
          options={[{ value: 'outline', label: 'Outlines, to cut' }, { value: 'middle', label: 'Middle lines, for CAD' }]}
        />
        <p className="note">
          {dxfLines === 'outline' ? 'The edge of everything that prints, in millimetres, one layer for each colour. Text stays text: turn it into curves before you cut it.'
            : 'Every line runs along its middle and knows its width, in millimetres. One layer for each kind of thing.'}
        </p>
        {dxfLines === 'middle' && <Toggle label="Arcs as short straight pieces" hint="For programs that do not understand arcs" checked={straight} onChange={setStraight} />}
      </>
    ),
    csv: <NumberField label="One row every" value={stepMm} min={1} max={1000} step={5} onChange={setStep} />,
    track: <p className="note">Contains the whole track, with its pictures, rules, robot and title block. It does not contain older versions.</p>,
  };

  return (
    <Dialog
      title="Export" size="medium"
      footer={
        share === null ? (
          <>
            <Button tone="quiet" onClick={() => openDialog('print')}>Print on paper instead…</Button><span className="foot-gap" />
            <Button tone="quiet" onClick={closeDialog}>Cancel</Button>
            <Button tone="primary" icon="download" disabled={tooLarge} onClick={() => void make()}>Download {FORMATS.find((f) => f.id === format)!.name}</Button>
          </>
        ) : (
          <><progress value={share} max={1} aria-label="Progress" /><span className="foot-gap" /><Button onClick={() => { stop.current = true; }}>Stop</Button></>
        )
      }
    >
      <div className="export">
        <div className="formats" role="radiogroup" aria-label="File type">
          {FORMATS.map((f) => (
            <label key={f.id} className={`format${format === f.id ? ' is-on' : ''}`}>
              <input type="radio" name="format" value={f.id} checked={format === f.id} onChange={() => setFormat(f.id)} />
              <span><b>{f.name}</b><small>{f.for}</small></span>
            </label>
          ))}
        </div>
        <div className="fields export-options">{OPTIONS[format]}</div>
      </div>
    </Dialog>
  );
}
