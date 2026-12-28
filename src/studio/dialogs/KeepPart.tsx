/** Gives what is selected a name, and keeps it as a part for every track. */
import { type FormEvent, useId, useState } from 'react';
import { nameOf } from '@/core/document/make';
import { makePart } from '@/core/document/part';
import { isVisible } from '@/core/document/paths';
import { countOf } from '@/core/units';
import { Button } from '@/ui/Button';
import { say } from '@/ui/messages';
import { chosen } from '../commands/arrange';
import { showOwnParts } from '../panels/OwnParts';
import { ItemPicture } from '../panels/tiles';
import { keepPart, sizeOf, useParts } from '../state/parts';
import { currentDoc, get } from '../state/store';
import { Field } from '../ui/controls';
import { Dialog, closeDialog } from '../ui/Dialog';

/** One thing brings its own name. Several get a number that is still free. */
function suggestion(): string {
  const things = chosen();
  if (things.length === 1) return nameOf(things[0]);
  const names = new Set(useParts.getState().list.map((p) => p.title));
  let n = 1;
  while (names.has(`Part ${n}`)) n++;
  return `Part ${n}`;
}

function NotPossible() {
  const hidden = chosen().every((e) => !isVisible(currentDoc(), e));
  return (
    <Dialog title="Save to My parts" size="small" footer={<Button onClick={closeDialog}>Close</Button>}>
      <p>{hidden ? 'What is selected is hidden. Show it first.' : 'What is selected sits on a line and needs it. Select that line as well.'}</p>
    </Dialog>
  );
}

export function KeepPart() {
  // Nothing on the board can change while the window is open, so one look is enough.
  const [made] = useState(() => makePart(currentDoc(), get().selection, suggestion()));
  const [name, setName] = useState(made?.part.title ?? '');
  const taken = useParts((s) => s.list.some((p) => p.title === name.trim()));
  const [form, field] = [useId(), useId()];
  if (!made) return <NotPossible />;
  const { part, left } = made;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const title = name.trim();
    if (!title || !(await keepPart({ ...part, title }))) return;
    closeDialog();
    const open = get().side === 'library';
    if (open) showOwnParts();
    say(`“${title}” is in the library now, under My parts.`, 'good', open ? undefined : { label: 'Show it', run: showOwnParts });
  };
  return (
    <Dialog
      title="Save to My parts" about="You can use it in every track. It is stored in this browser only." size="small"
      footer={<><Button tone="quiet" onClick={closeDialog}>Cancel</Button><Button tone="primary" type="submit" form={form} disabled={!name.trim()}>Save part</Button></>}
    >
      <form id={form} className="part-new" onSubmit={(e) => void save(e)}>
        <ItemPicture item={{ type: 'own', kind: part.id, part }} />
        <Field label="Name" htmlFor={field} wide>
          <input id={field} className="input" data-first autoComplete="off" maxLength={60} value={name} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} />
        </Field>
        <p className="note">{sizeOf(part, currentDoc().displayUnit)}{taken && '. You already have a part with this name.'}</p>
        {left > 0 && <p className="note">{countOf(left, 'thing')} {left === 1 ? 'is' : 'are'} left out, because the line below {left === 1 ? 'it' : 'them'} is not selected.</p>}
      </form>
    </Dialog>
  );
}
