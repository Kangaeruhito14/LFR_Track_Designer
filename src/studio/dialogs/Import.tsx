/** Asks how large an imported drawing is. A wrong guess here would make every number after it wrong. */
import { useMemo, useState } from 'react';
import { trackFromDrawing } from '@/core/import';
import { thumbnail } from '@/core/export/thumbnail';
import { countOf, formatLength, trimNumber } from '@/core/units';
import { Button } from '@/ui/Button';
import { Picture } from '@/ui/Picture';
import { say } from '@/ui/messages';
import { switchTo, useImport } from '../commands/files';
import { useStudio } from '../state/store';
import { NumberField } from '../ui/controls';
import { Dialog, closeDialog } from '../ui/Dialog';

/** The drawing was read with 96 units per inch. These turn that into the other common meanings. */
const UNITS = [
  { id: 'css', name: 'As it is', about: '1 unit is 1/96 inch, as in Inkscape and Figma', k: 1 },
  { id: 'pt', name: 'Points', about: '1 unit is 1/72 inch, as in Adobe Illustrator', k: 96 / 72 },
  { id: 'mm', name: 'Millimetres', about: '1 unit is 1 mm, as in many CAD programs', k: 96 / 25.4 },
] as const;

type Choice = (typeof UNITS)[number]['id'] | 'own';

export function Import() {
  const { drawing, name } = useImport();
  const unit = useStudio((s) => s.settings.unit);
  const [choice, setChoice] = useState<Choice>('css');
  const [own, setOwn] = useState<number | null>(null);
  const picture = useMemo(() => (drawing ? thumbnail(trackFromDrawing(drawing, name).doc) : ''), [drawing, name]);
  if (!drawing) return null;
  const k = choice === 'own' ? (own ?? drawing.widthMm) / drawing.widthMm : UNITS.find((u) => u.id === choice)!.k;
  const size = (f: number) => `${formatLength(drawing.widthMm * f, unit)} × ${formatLength(drawing.heightMm * f, unit)}`;
  const open = async () => {
    const { doc, notes } = trackFromDrawing(drawing, name, k);
    if (!(await switchTo({ ...doc, displayUnit: unit }, null, true))) return;
    say(notes.length > 0 ? `Imported. ${notes.join(' ')}` : 'Imported. Check the line width first: it was read from the drawing.', notes.length > 0 ? 'bad' : 'good');
  };
  return (
    <Dialog
      title="How large is this drawing?" size="medium"
      about={drawing.sized ? 'The file names its size. Check that it is the size of the real mat.' : 'The file does not say how large it is, so please choose.'}
      footer={<><span className="foot-gap" /><Button tone="quiet" onClick={closeDialog}>Cancel</Button><Button tone="primary" onClick={() => void open()}>Import at {size(k)}</Button></>}
    >
      <div className="import">
        <div>
          <Picture svg={picture} alt="The imported drawing" ratio={drawing.widthMm / drawing.heightMm} />
          <p className="note">{name}: {countOf(drawing.shapes.length, 'shape')}</p>
          {drawing.notes.map((n) => <p key={n} className="note note-warn">{n}</p>)}
        </div>
        <div className="formats" role="radiogroup" aria-label="Size of the drawing">
          {UNITS.map((u) => (
            <label key={u.id} className={`format${choice === u.id ? ' is-on' : ''}`}>
              <input type="radio" name="unit" checked={choice === u.id} onChange={() => setChoice(u.id)} /><span><b>{size(u.k)}</b><small>{u.name}: {u.about}</small></span>
            </label>
          ))}
          <label className={`format${choice === 'own' ? ' is-on' : ''}`}>
            <input type="radio" name="unit" checked={choice === 'own'} onChange={() => setChoice('own')} />
            <span>
              <b>I know the width</b>
              <NumberField bare label="Real width of the drawing" value={own ?? drawing.widthMm * k} min={10} max={50000} step={10} onChange={(v) => { setOwn(v); setChoice('own'); }} />
              <small>{choice === 'own' && `${trimNumber(k, 4)} times the size in the file`}</small>
            </span>
          </label>
        </div>
      </div>
    </Dialog>
  );
}
