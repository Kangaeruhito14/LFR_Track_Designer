/** Printing at true size. What the preview shows is exactly what the PDF contains. */
import { type CSSProperties, useDeferredValue, useMemo, useRef, useState } from 'react';
import { DEFAULT_PRINT, PAPERS, PRINT_LIMITS, type PrintLayout, type PrintOptions, ROLLS } from '@/core/print/options';
import type { Page } from '@/core/print/page';
import { pageToSvg } from '@/core/print/page';
import { planPrint } from '@/core/print/plan';
import { preflight } from '@/core/print/preflight';
import { buildScene, hasObjects } from '@/core/scene/build';
import type { Scene } from '@/core/scene/nodes';
import { countOf, formatLength } from '@/core/units';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { LatePicture } from '@/ui/Picture';
import { downloadPdf } from '../commands/output';
import { currentDoc, useDoc, useStudio } from '../state/store';
import { NumberField, Segmented, Select, Toggle } from '../ui/controls';
import { Dialog, closeDialog } from '../ui/Dialog';

const LAYOUTS: readonly { readonly id: PrintLayout; readonly name: string; readonly about: string }[] = [
  { id: 'sheet', name: 'One sheet', about: 'As large as the board, for a print shop' },
  { id: 'strips', name: 'Strips from a roll', about: 'Long strips of paper, vinyl or banner' },
  { id: 'tiles', name: 'Many pages', about: 'Your own printer, then tape them together' },
  { id: 'overview', name: 'Overview', about: 'The whole track small on one page' },
];

/** The one thing people get wrong after a good file. */
function advice(options: PrintOptions, widthMm: string, pages: number): string {
  if (options.layout === 'overview') return 'The overview is made smaller. Its scale is printed on it.';
  if (options.layout === 'sheet') return `Ask the print shop for 100 %, without fitting it to anything. The finished mat must measure ${widthMm} across.`;
  return `Print at 100 % (“Actual size”), never “Fit to page”.${options.map && pages > 1 ? ' Then measure the 100 mm bar on the first page.' : ''}`;
}

/** What was chosen last, for as long as the studio is open. */
let remembered: PrintOptions = DEFAULT_PRINT;

function PageView({ page, scene, index }: { page: Page; scene: Scene; index: number }) {
  const make = useMemo(() => () => pageToSvg(page, scene, { assets: currentDoc().assets, prefix: `p${index}` }), [page, scene, index]);
  const ratio = page.widthMm / page.heightMm;
  return (
    <figure className="page" style={{ '--ratio': ratio } as CSSProperties}>
      <LatePicture make={make} alt={`Page ${page.label}`} ratio={ratio} />
      <figcaption>{page.label}</figcaption>
    </figure>
  );
}

function Options({ options, objects, change }: { options: PrintOptions; objects: boolean; change: (next: Partial<PrintOptions>) => void }) {
  const { layout } = options;
  const own = !ROLLS.some((r) => r.widthMm === options.rollMm);
  const pages = layout === 'tiles' || layout === 'strips';
  return (
    <div className="fields">
      {(layout === 'tiles' || layout === 'overview') && (
        <>
          <Select label="Paper" value={options.paperId} options={PAPERS.map((p) => ({ value: p.id, label: p.label }))} onChange={(paperId) => change({ paperId })} />
          <Segmented label="Direction" value={options.orientation} options={[{ value: 'auto', label: 'Best' }, { value: 'portrait', label: 'Upright' }, { value: 'landscape', label: 'Lying' }]} onChange={(orientation) => change({ orientation })} />
        </>
      )}
      {layout === 'strips' && (
        <>
          <Select label="Roll width" wide value={own ? 'own' : String(options.rollMm)} options={[...ROLLS.map((r) => ({ value: String(r.widthMm), label: r.label })), { value: 'own', label: 'Another width' }]} onChange={(v) => change({ rollMm: v === 'own' ? 1000 : Number(v) })} />
          {own && <NumberField label="Width" value={options.rollMm} min={PRINT_LIMITS.rollMm[0]} max={PRINT_LIMITS.rollMm[1]} step={10} onChange={(rollMm) => change({ rollMm })} />}
        </>
      )}
      {pages && (
        <>
          <NumberField label="Margin" hint="Edge that the printer cannot reach" value={options.marginMm} min={PRINT_LIMITS.marginMm[0]} max={PRINT_LIMITS.marginMm[1]} step={1} onChange={(marginMm) => change({ marginMm })} />
          <NumberField label="Overlap" hint="Neighbouring pages both show this much" value={options.overlapMm} min={PRINT_LIMITS.overlapMm[0]} max={PRINT_LIMITS.overlapMm[1]} step={1} onChange={(overlapMm) => change({ overlapMm })} />
          <Toggle label="Page names and alignment crosses" checked={options.marks} onChange={(marks) => change({ marks })} />
          <Toggle label="First page shows how they fit" checked={options.map} onChange={(map) => change({ map })} />
          <Toggle label="Skip pages with nothing on them" checked={options.skipBlank} onChange={(skipBlank) => change({ skipBlank })} />
        </>
      )}
      {layout === 'sheet' && (
        <>
          <NumberField label="Bleed" hint="Extra board colour that is cut off" value={options.bleedMm} min={PRINT_LIMITS.bleedMm[0]} max={PRINT_LIMITS.bleedMm[1]} step={5} onChange={(bleedMm) => change({ bleedMm })} />
          <Toggle label="Cutting marks" hint="Outside the corners, so the page gets larger" checked={options.cuttingMarks} onChange={(cuttingMarks) => change({ cuttingMarks })} />
        </>
      )}
      {objects && <Toggle label="Marks where objects go" checked={options.placementMarks} onChange={(placementMarks) => change({ placementMarks })} />}
    </div>
  );
}

export function Print() {
  const doc = useDoc();
  const unit = useStudio((s) => s.history.present.displayUnit);
  const [options, setOptions] = useState(remembered);
  const settled = useDeferredValue(options);
  const [share, setShare] = useState<number | null>(null);
  const stop = useRef(false);
  const change = (next: Partial<PrintOptions>) => { remembered = { ...options, ...next }; setOptions(remembered); };

  const scene = useMemo(() => buildScene(doc, { print: true, placementMarks: settled.placementMarks }), [doc, settled.placementMarks]);
  const plan = useMemo(() => planPrint(doc, scene, settled), [doc, scene, settled]);
  const notes = useMemo(() => preflight(doc, settled, plan), [doc, settled, plan]);
  const { pages } = plan;
  // The first page can be the map, so the size is read from the last one.
  const sample = pages.at(-1);

  const make = async (): Promise<void> => {
    stop.current = false;
    setShare(0);
    const ok = await downloadPdf(doc, pages, settled.layout === 'sheet' ? undefined : settled.layout, scene, { onProgress: setShare, stopped: () => stop.current });
    setShare(null);
    if (ok) closeDialog();
  };

  return (
    <Dialog
      title="Print" size="full"
      footer={
        share === null ? (
          <>
            <p className="foot-note">{plan.problem ? '' : advice(settled, formatLength(doc.board.widthMm, unit), pages.length)}</p>
            <span className="foot-gap" />
            <Button tone="quiet" onClick={closeDialog}>Cancel</Button>
            <Button tone="primary" icon="download" disabled={pages.length === 0} onClick={() => void make()}>Download PDF</Button>
          </>
        ) : (
          <><progress value={share} max={1} aria-label="Progress" /><span className="foot-gap" /><Button onClick={() => { stop.current = true; }}>Stop</Button></>
        )
      }
    >
      <div className="print">
        <div className="print-options">
          <div className="formats" role="radiogroup" aria-label="How to print">
            {LAYOUTS.map((l) => (
              <label key={l.id} className={`format${options.layout === l.id ? ' is-on' : ''}`}>
                <input type="radio" name="layout" value={l.id} checked={options.layout === l.id} onChange={() => change({ layout: l.id })} />
                <span><b>{l.name}</b><small>{l.about}</small></span>
              </label>
            ))}
          </div>
          <Options options={options} objects={hasObjects(doc)} change={change} />
        </div>
        <div className="print-pages">
          <p className="print-sum" role="status">
            {plan.problem ?? (
              <>
                <b>{countOf(pages.length, 'page')}</b>
                {sample && <> of {formatLength(sample.widthMm, unit)} × {formatLength(sample.heightMm, unit)}</>}
                {plan.blank > 0 && <>, {countOf(plan.blank, 'empty page')} left out</>}
              </>
            )}
          </p>
          {notes.length > 0 && <ul className="print-notes">{notes.map((n) => <li key={n.text} className={n.severity === 'warning' ? 'is-warn' : ''}><Icon name={n.severity === 'warning' ? 'warning' : 'info'} size={16} />{n.text}</li>)}</ul>}
          <div className={`pages pages-${settled.layout}`}>{pages.map((p, i) => <PageView key={`${p.label} ${i}`} page={p} scene={scene} index={i} />)}</div>
        </div>
      </div>
    </Dialog>
  );
}
