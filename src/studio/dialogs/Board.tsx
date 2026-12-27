/** The size of the board, and what happens to the track on it. */
import { useMemo, useState } from 'react';
import { boundsOf } from '@/core/document/bounds';
import { BOARD_PRESETS } from '@/core/document/create';
import { resizeBoard, transformElement } from '@/core/document/edit';
import type { TrackDocument } from '@/core/document/types';
import * as B from '@/core/geometry/bounds';
import { moveBy } from '@/core/geometry/transform';
import { formatLength } from '@/core/units';
import { Button } from '@/ui/Button';
import { currentDoc, edit, useDoc, zoomToFit } from '../state/store';
import { NumberField } from '../ui/controls';
import { Dialog, closeDialog } from '../ui/Dialog';

type Side = 0 | 0.5 | 1;
const SIDES: readonly Side[] = [0, 0.5, 1];
const NAME = { x: { 0: 'left', 0.5: 'middle', 1: 'right' }, y: { 0: 'top', 0.5: 'centre', 1: 'bottom' } } as const;

const contentOf = (doc: TrackDocument): B.Bounds => boundsOf(doc, new Set(doc.elements.map((e) => e.id)));

/** Cuts the board to the track, with the same edge all round. */
function fitTo(doc: TrackDocument, edgeMm: number): TrackDocument {
  const box = contentOf(doc);
  if (B.isEmpty(box)) return doc;
  const up = (v: number) => Math.ceil(v / 10) * 10;
  const t = moveBy(edgeMm - box.minX, edgeMm - box.minY);
  return {
    ...doc, board: { ...doc.board, widthMm: up(B.width(box) + 2 * edgeMm), heightMm: up(B.height(box) + 2 * edgeMm) },
    elements: doc.elements.map((e) => transformElement(e, t)), guides: [],
  };
}

export function Board() {
  const doc = useDoc();
  const { board, displayUnit: unit } = doc;
  const [size, setSize] = useState({ w: board.widthMm, h: board.heightMm });
  const [keep, setKeep] = useState<{ x: Side; y: Side }>({ x: 0, y: 0 });
  const [edgeMm, setEdge] = useState(150);
  const outside = useMemo(() => {
    const box = contentOf(resizeBoard(doc, size.w, size.h, keep));
    return !B.isEmpty(box) && (box.minX < -1 || box.minY < -1 || box.maxX > size.w + 1 || box.maxY > size.h + 1);
  }, [doc, size, keep]);
  const finish = (label: string, next: TrackDocument) => {
    edit(label, next);
    zoomToFit();
    closeDialog();
  };
  return (
    <Dialog
      title="Board size" size="medium"
      footer={<><span className="foot-gap" /><Button tone="quiet" onClick={closeDialog}>Cancel</Button><Button tone="primary" onClick={() => finish('Change board', resizeBoard(currentDoc(), size.w, size.h, keep))}>Change to {formatLength(size.w, unit)} × {formatLength(size.h, unit)}</Button></>}
    >
      <div className="board-size">
        <div className="chips">
          {BOARD_PRESETS.map((b) => (
            <button key={b.id} type="button" className="chip" aria-pressed={size.w === b.widthMm && size.h === b.heightMm} title={b.detail} onClick={() => setSize({ w: b.widthMm, h: b.heightMm })}>{b.label}</button>
          ))}
          <button type="button" className="chip" onClick={() => setSize({ w: size.h, h: size.w })}>Swap sides</button>
        </div>
        <div className="fields">
          <NumberField label="Width" value={size.w} min={50} max={50000} step={10} onChange={(w) => setSize({ ...size, w })} />
          <NumberField label="Height" value={size.h} min={50} max={50000} step={10} onChange={(h) => setSize({ ...size, h })} />
        </div>
        <div className="keep">
          <span>The track keeps its distance from the marked corner or side</span>
          <div className="keep-grid" role="radiogroup" aria-label="What the track keeps its distance from">
            {SIDES.flatMap((y) => SIDES.map((x) => (
              <button key={`${x} ${y}`} type="button" role="radio" aria-checked={keep.x === x && keep.y === y} aria-label={`${NAME.y[y]} ${NAME.x[x]}`} onClick={() => setKeep({ x, y })} />
            )))}
          </div>
        </div>
        {outside && <p className="note note-warn">Part of the track would lie outside this board.</p>}
        <div className="board-fit">
          <p>Or cut the board to the track, with this much free edge all round:</p>
          <NumberField bare label="Free edge" value={edgeMm} min={0} max={5000} step={10} onChange={setEdge} />
          <Button disabled={doc.elements.length === 0} onClick={() => finish('Fit board to track', fitTo(currentDoc(), edgeMm))}>Fit to the track</Button>
        </div>
      </div>
    </Dialog>
  );
}
