/** The strip above the board. It shows what the active tool, or the selection, can do right now. */
import { type KeyboardEvent, useState } from 'react';
import { itemName } from '@/core/document/make';
import { formatLength, parseLength, parseNumber } from '@/core/units';
import { dist } from '@/core/geometry/vec';
import { isTouch } from '@/platform/screen';
import { Button, IconButton } from '@/ui/Button';
import type { IconName } from '@/ui/Icon';
import { type PointKind, removePoints, setPointKind } from '../commands/lines';
import { type CommandId, runCommand, useCommand } from '../commands/table';
import { changeSettings, useDoc, useStudio } from '../state/store';
import { TOOLS, switchTool } from '../tools';
import { applyCalibration, useCalibration } from '../tools/calibrate';
import { nextChoice, refreshConnection, useConnect } from '../tools/connect';
import { addPoint, dropPoint, finishLine, setPenMode, usePen } from '../tools/pen';
import { mirrorGhost, turnGhost } from '../tools/place';
import { NumberField, Segmented } from '../ui/controls';

function Radius({ after }: { after?: () => void }) {
  const radius = useStudio((s) => s.settings.cornerRadiusMm);
  return (
    <span className="option">
      <span>Corner radius</span>
      <NumberField bare label="Corner radius" value={radius} min={0} max={20000} step={10} onChange={(cornerRadiusMm) => { changeSettings({ cornerRadiusMm }); after?.(); }} />
    </span>
  );
}

/** Length and turn of the next piece, for drawings that are given in numbers. */
function ExactPiece() {
  const unit = useDoc().displayUnit;
  const [length, setLength] = useState('');
  const [turn, setTurn] = useState('');
  const [wrong, setWrong] = useState(false);
  const add = (): void => {
    const mm = parseLength(length, unit);
    const deg = turn.trim() === '' ? null : parseNumber(turn.replace('°', ''));
    if (mm === null || mm <= 0 || (deg === null && turn.trim() !== '')) {
      setWrong(true);
      return;
    }
    addPoint(mm, deg);
    setLength('');
    setTurn('');
    setWrong(false);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (length.trim() === '') finishLine();
      else add();
      e.currentTarget.closest('.exact')?.querySelector<HTMLInputElement>('[data-field="pen-length"]')?.focus();
    } else if (e.key === 'Escape') {
      setLength('');
      setTurn('');
      setWrong(false);
      e.currentTarget.blur();
    }
  };
  const shared = { className: 'input input-number', inputMode: 'decimal' as const, autoComplete: 'off', onKeyDown };
  return (
    <span className="option exact">
      <input {...shared} data-field="pen-length" aria-label={`Length of the next piece in ${unit}`} placeholder={`Length, ${unit}`} aria-invalid={wrong || undefined} value={length} onChange={(e) => { setLength(e.target.value); setWrong(false); }} />
      <input
        {...shared} aria-label="Turn to the right in degrees" data-tip="Turn from the current direction. Right is positive, empty follows the pointer" placeholder="Turn, °" aria-invalid={wrong || undefined} value={turn}
        onChange={(e) => { setTurn(e.target.value); setWrong(false); }}
      />
      <Button small onClick={add} disabled={length.trim() === ''}>Add</Button>
    </span>
  );
}

function Pen() {
  const mode = useStudio((s) => s.pen.mode);
  const points = usePen((s) => s.points);
  return (
    <>
      <Segmented bare label="Pieces" value={mode} options={[{ value: 'straight', label: 'Straight' }, { value: 'arc', label: 'Arc' }]} onChange={setPenMode} />
      <Radius />
      {points > 0 && (
        <>
          <ExactPiece />
          <IconButton icon="undo" label="Take back the last point" keys="Backspace" onClick={dropPoint} />
          <Button small tone="primary" onClick={finishLine}>Finish</Button>
        </>
      )}
    </>
  );
}

function Points() {
  const count = useStudio((s) => s.nodes.size);
  const KINDS: readonly { kind: PointKind; icon: IconName; label: string }[] = [
    { kind: 'corner', icon: 'corner', label: 'Sharp corner' }, { kind: 'rounded', icon: 'rounded', label: 'Rounded corner' }, { kind: 'smooth', icon: 'smooth', label: 'Free curve' },
  ];
  return (
    <>
      {count === 0 ? <span className="option-hint">Pick a point, or drag a box around several</span> : (
        <>
          {KINDS.map((k) => <IconButton key={k.kind} icon={k.icon} label={k.label} onClick={() => setPointKind(k.kind)} />)}
          <IconButton icon="scissors" label="Split the line here" disabled={count !== 1} onClick={() => runCommand('split')} />
          <IconButton icon="trash" label="Delete the point" keys="Delete" onClick={removePoints} />
        </>
      )}
      <Button small tone="primary" onClick={() => switchTool('select')}>Done</Button>
    </>
  );
}

function Connect() {
  const picked = useConnect((s) => s.picked);
  return (
    <>
      <span className="option-hint">{picked ? 'Now pick the other end' : 'Pick an open end'}</span>
      <Radius after={refreshConnection} />
      {picked && <Button small onClick={nextChoice} data-tip="Tab">Another way round</Button>}
    </>
  );
}

function Place() {
  const item = useStudio((s) => s.item);
  if (!item) return null;
  const turns = item.type === 'component' || item.type === 'marker' || item.type === 'prop';
  return (
    <>
      <span className="option-hint"><b>{itemName(item)}</b> {item.type === 'span' ? 'goes on a line' : isTouch() ? 'goes where you touch the board' : 'follows the pointer'}</span>
      {turns && <IconButton icon="rotate" label="Turn 90°" keys="R" onClick={() => turnGhost(90)} />}
      {item.type === 'component' && <IconButton icon="flipY" label="Mirror" keys="F" onClick={mirrorGhost} />}
      <Button small onClick={() => switchTool('select')}>Cancel</Button>
    </>
  );
}

function Calibrate() {
  const { a, b } = useCalibration();
  const unit = useDoc().displayUnit;
  if (!a || !b || dist(a, b) < 1) {
    return <><span className="option-hint">Drag along something in the photo whose real length you know</span><Button small onClick={() => switchTool('select')}>Cancel</Button></>;
  }
  return (
    <>
      <span className="option-hint">This measures {formatLength(dist(a, b), unit)} now. Its real length:</span>
      <span className="option"><NumberField bare label="Real length" name="true-length" value={null} placeholder={`Length, ${unit}`} min={1} max={50000} onChange={applyCalibration} /></span>
      <Button small onClick={() => switchTool('select')}>Cancel</Button>
    </>
  );
}

const QUICK: readonly { readonly id: CommandId; readonly icon: IconName }[] = [
  { id: 'duplicate', icon: 'copy' }, { id: 'turnRight', icon: 'rotate' }, { id: 'flipX', icon: 'flipX' }, { id: 'lock', icon: 'lock' }, { id: 'delete', icon: 'trash' },
];

function Quick({ id, icon }: { id: CommandId; icon: IconName }) {
  const { enabled, label } = useCommand(id);
  return <IconButton icon={icon} label={label} disabled={!enabled} onClick={() => runCommand(id)} />;
}

function Selected() {
  const line = useStudio((s) => {
    if (s.selection.size !== 1) return false;
    const e = s.history.present.elements.find((x) => s.selection.has(x.id));
    return (e?.type === 'path' || e?.type === 'zone') && !e.locked;
  });
  return (
    <>
      {line && <Button small className="icon-on-phone" icon="points" onClick={() => switchTool('points')}>Edit points</Button>}
      {QUICK.map((q) => <Quick key={q.id} {...q} />)}
    </>
  );
}

export function OptionsBar() {
  const tool = useStudio((s) => s.tool);
  const some = useStudio((s) => s.selection.size > 0);
  const busy = useStudio((s) => s.draft !== null && s.tool === 'select');
  if (tool === 'select' && (!some || busy)) return null;
  const inside = tool === 'select' ? <Selected /> : tool === 'pen' ? <Pen /> : tool === 'points' ? <Points /> : tool === 'connect' ? <Connect /> : tool === 'place' ? <Place />
    : tool === 'calibrate' ? <Calibrate /> : <span className="option-hint">{TOOLS[tool].hint}</span>;
  return <div className={`options${tool === 'select' ? '' : ' options-tool'}`} role="toolbar" aria-label={tool === 'select' ? 'Selection' : TOOLS[tool].name}>{inside}</div>;
}
