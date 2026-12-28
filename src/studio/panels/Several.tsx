/** Fields for more than one selected thing. */
import { boundsOf } from '@/core/document/bounds';
import { changeElements } from '@/core/document/edit';
import type { ComponentElement, PathElement, TrackElement } from '@/core/document/types';
import * as B from '@/core/geometry/bounds';
import { countOf, formatLength } from '@/core/units';
import { IconButton } from '@/ui/Button';
import type { IconName } from '@/ui/Icon';
import { type CommandId, runCommand, useCommand } from '../commands/table';
import { edit, useDoc } from '../state/store';
import { NumberField } from '../ui/controls';
import { CommandButton, Section } from './parts';

function CommandIcon({ id, icon }: { id: CommandId; icon: IconName }) {
  const { enabled, label } = useCommand(id);
  return <IconButton icon={icon} label={label} disabled={!enabled} onClick={() => runCommand(id)} />;
}

const isLine = (e: TrackElement): e is PathElement | ComponentElement => e.type === 'path' || e.type === 'component';

export function Several({ elements }: { elements: readonly TrackElement[] }) {
  const doc = useDoc();
  const ids = new Set(elements.map((e) => e.id));
  const box = boundsOf(doc, ids);
  const lines = elements.filter(isLine);
  const widths = lines.map((e) => e.widthMm ?? doc.line.widthMm);
  return (
    <>
      <div className="who"><p className="who-many">{countOf(elements.length, 'thing')} selected</p><IconButton icon="trash" label="Delete" tip="left" onClick={() => runCommand('delete')} /></div>
      {!B.isEmpty(box) && <p className="note">{formatLength(B.width(box), doc.displayUnit)} × {formatLength(B.height(box), doc.displayUnit)} together</p>}
      <Section title="Line up">
        <div className="icon-row">
          <CommandIcon id="alignLeft" icon="alignLeft" /><CommandIcon id="alignCentre" icon="alignCentre" /><CommandIcon id="alignRight" icon="alignRight" />
          <span className="icon-gap" />
          <CommandIcon id="alignTop" icon="alignTop" /><CommandIcon id="alignMiddle" icon="alignMiddle" /><CommandIcon id="alignBottom" icon="alignBottom" />
          <span className="icon-gap" />
          <CommandIcon id="spreadX" icon="spreadX" /><CommandIcon id="spreadY" icon="spreadY" />
        </div>
      </Section>
      {lines.length > 0 && (
        <Section title="Lines">
          <NumberField
            label="Width" min={1} max={500} step={1} value={widths.every((w) => w === widths[0]) ? widths[0] : null}
            onChange={(widthMm) => edit('Change line width', (d) => changeElements(d, new Set(lines.map((e) => e.id)), (e) => ({ ...e, widthMm }) as TrackElement), { merge: `width ${[...ids].join(' ')}` })}
          />
          <div className="buttons"><CommandButton id="join" /><CommandButton id="round" /><CommandButton id="reverse" /><CommandButton id="convert" /></div>
        </Section>
      )}
      <Section title="Together">
        <div className="buttons"><CommandButton id="group" /><CommandButton id="ungroup" /><CommandButton id="duplicate" /><CommandButton id="turnRight" /><CommandButton id="flipX" /><CommandButton id="flipY" /><CommandButton id="keepPart" /></div>
      </Section>
    </>
  );
}
