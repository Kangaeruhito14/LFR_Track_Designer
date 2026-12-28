/** Asks how large an imported drawing is. A wrong guess here would make every number after it wrong. */
import { useMemo, useState } from 'react';
import { UNIT_MM, addDrawing, trackFromDrawing } from '@/core/import';
import { thumbnail } from '@/core/export/thumbnail';
import { countOf, formatLength, trimNumber } from '@/core/units';
import { Button } from '@/ui/Button';
import { Picture } from '@/ui/Picture';
import { say } from '@/ui/messages';
import { switchTo, useImport } from '../commands/files';
import { currentDoc, edit, useStudio } from '../state/store';
import { switchTool } from '../tools';
import { NumberField } from '../ui/controls';
import { Dialog, closeDialog } from '../ui/Dialog';

const UNITS = [
  { id: 'px', about: '1 unit is 1/96 inch, as in Inkscape and Figma' },
  { id: 'pt', about: '1 unit is 1/72 inch, as in Adobe Illustrator' },
  { id: 'mm', about: '1 unit is 1 mm, as in many CAD programs' },
] as const;

type Choice = (typeof UNITS)[number]['id'] | 'file' | 'own';

export function Import() {
  const { drawing, name, onto } = useImport();
  const unit = useStudio((s) => s.settings.unit);
  const canAdd = useStudio((s) => s.history.present.elements.length > 0) || onto;
  const [choice, setChoice] = useState<Choice>(() => UNITS.find((u) => UNIT_MM[u.id] === drawing?.unitMm)?.id ?? 'file');
  const [own, setOwn] = useState(0);
  const picture = useMemo(() => (drawing ? thumbnail(trackFromDrawing(drawing, name).doc) : ''), [drawing, name]);
  if (!drawing) return null;
  const { unitMm, widthMm, heightMm } = drawing;
  const choices = unitMm === null ? [{ id: 'file', about: 'As the file says', k: 1 } as const] : UNITS.map((u) => ({ ...u, k: UNIT_MM[u.id] / unitMm }));
  const k = choices.find((c) => c.id === choice)?.k ?? own / widthMm;
  const know = () => { setOwn(widthMm * k); setChoice('own'); };
  const size = (f: number) => `${formatLength(widthMm * f, unit)} × ${formatLength(heightMm * f, unit)}`;
  const tell = (done: string, notes: readonly string[]) => say([done, ...notes].join(' '), notes.length > 0 ? 'bad' : 'good');
  const open = async () => {
    const { doc, notes } = trackFromDrawing(drawing, name, k);
    if (await switchTo({ ...doc, displayUnit: unit }, null, true)) tell(notes.length > 0 ? 'Imported.' : 'Imported. Check the line width first: it was read from the drawing.', notes);
  };
  const add = () => {
    const { doc, ids, notes } = addDrawing(currentDoc(), drawing, k);
    closeDialog();
    if (!edit('Add drawing', doc, { select: ids })) return;
    switchTool('select');
    tell('Added in the middle of the board.', notes);
  };
  const buttons = [
    <Button key="open" tone={onto ? undefined : 'primary'} onClick={() => void open()}>New track</Button>,
    canAdd && <Button key="add" tone={onto ? 'primary' : undefined} onClick={add}>Add to this track</Button>,
  ];
  return (
    <Dialog
      title="How large is this drawing?" size="medium"
      about={unitMm === null ? 'The file names its size. Check that it is the real one.' : 'The file does not say how large it is, so please choose.'}
      footer={(
        <>
          <span className="foot-gap" />
          <Button tone="quiet" onClick={closeDialog}>Cancel</Button>
          {onto ? buttons : buttons.reverse()}
        </>
      )}
    >
      <div className="import">
        <div>
          <Picture svg={picture} alt="The imported drawing" ratio={widthMm / heightMm} />
          <p className="note">{name}: {countOf(drawing.shapes.length, 'shape')}</p>
          {drawing.notes.map((n) => <p key={n} className="note note-warn">{n}</p>)}
        </div>
        <div className="formats" role="radiogroup" aria-label="Size of the drawing">
          {choices.map((c) => (
            <label key={c.id} className={`format${choice === c.id ? ' is-on' : ''}`}>
              <input type="radio" name="unit" checked={choice === c.id} onChange={() => setChoice(c.id)} /><span><b>{size(c.k)}</b><small>{c.about}</small></span>
            </label>
          ))}
          <label className={`format${choice === 'own' ? ' is-on' : ''}`} onClick={know}>
            <input type="radio" name="unit" checked={choice === 'own'} onChange={know} />
            <span>
              <b>I know the width</b>
              <NumberField bare label="Real width of the drawing" value={widthMm * k} min={10} max={50000} step={10} onChange={(v) => { setOwn(v); setChoice('own'); }} />
              {choice === 'own' && <small>{size(k)}{unitMm === null && `, ${trimNumber(k, 4)} times the size in the file`}</small>}
            </span>
          </label>
        </div>
      </div>
    </Dialog>
  );
}
