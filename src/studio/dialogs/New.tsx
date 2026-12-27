/** Where a track begins: an empty board, a template, or something made earlier. */
import { useEffect, useMemo, useState } from 'react';
import { BOARD_PRESETS, createDocument } from '@/core/document/create';
import type { TrackDocument } from '@/core/document/types';
import { thumbnail } from '@/core/export/thumbnail';
import { newTrackFor } from '@/core/rules/new-track';
import { PROFILES } from '@/core/rules/profiles';
import { type TrackInfo, listTracks, loadTrack } from '@/storage/tracks';
import { TEMPLATES } from '@/templates';
import { Button } from '@/ui/Button';
import { Picture } from '@/ui/Picture';
import { say } from '@/ui/messages';
import { asNew, openFile, switchTo } from '../commands/files';
import { textOf } from '../state/autosave';
import { get, openDialog } from '../state/store';
import { NumberField, Segmented } from '../ui/controls';
import { Dialog, closeDialog } from '../ui/Dialog';

const LARGEST = 6000;

const begin = (doc: TrackDocument): void => void switchTo({ ...doc, displayUnit: get().settings.unit }, null);

function blank(widthMm: number, heightMm: number, dark: boolean): TrackDocument {
  const doc = createDocument({ widthMm, heightMm });
  return dark ? { ...doc, board: { ...doc.board, color: '#000000' }, line: { ...doc.line, color: '#ffffff' } } : doc;
}

/** A board to choose, drawn at the same scale as the others. */
function Board({ name, detail, make }: { name: string; detail: string; make: () => TrackDocument }) {
  const { widthMm, heightMm, color } = make().board;
  return (
    <button type="button" className="board-choice" onClick={() => begin(make())}>
      <svg viewBox={`0 0 ${LARGEST} 4000`} preserveAspectRatio="xMinYMax meet" aria-hidden="true"><rect className={color === '#000000' ? 'is-dark' : undefined} x={0} y={4000 - heightMm} width={widthMm} height={heightMm} /></svg>
      <span><b>{name}</b><small>{detail}</small></span>
    </button>
  );
}

function Blank() {
  const [size, setSize] = useState({ w: 2400, h: 1200 });
  const [style, setStyle] = useState<'light' | 'dark'>('light');
  return (
    <section className="new-blank">
      <h3>Empty board</h3>
      <Segmented bare label="Colours" value={style} options={[{ value: 'light', label: 'Black line on white' }, { value: 'dark', label: 'White line on black' }]} onChange={setStyle} />
      <div className="boards">
        {BOARD_PRESETS.map((b) => <Board key={b.id} name={b.label} detail={b.detail} make={() => blank(b.widthMm, b.heightMm, style === 'dark')} />)}
      </div>
      <div className="fields new-size">
        <NumberField label="Width" value={size.w} min={50} max={50000} step={100} onChange={(w) => setSize({ ...size, w })} />
        <NumberField label="Height" value={size.h} min={50} max={50000} step={100} onChange={(h) => setSize({ ...size, h })} />
        <Button onClick={() => begin(blank(size.w, size.h, style === 'dark'))}>Start with this size</Button>
      </div>
    </section>
  );
}

function ForRulebook() {
  return (
    <section>
      <h3>Empty board for a rulebook</h3>
      <div className="boards">
        {PROFILES.map((p) => p.board && (
          <Board key={p.id} name={p.name} detail={`${p.board.widthMm} × ${p.board.heightMm} mm, line ${p.board.lineMm} mm`} make={() => newTrackFor(p)} />
        ))}
      </div>
    </section>
  );
}

function Templates() {
  const cards = useMemo(() => TEMPLATES.map((t) => { const doc = t.build(); return { t, picture: thumbnail(doc), doc }; }), []);
  return (
    <section>
      <h3>Templates</h3>
      <div className="cards">
        {cards.map(({ t, picture, doc }) => (
          <button key={t.id} type="button" className="card" onClick={() => void switchTo(asNew(t.build()), null)}>
            <Picture svg={picture} alt="" ratio={2} />
            <b>{t.name}</b>
            <small>{t.level} · {doc.board.widthMm} × {doc.board.heightMm} mm</small>
            <span>{t.about}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Recent() {
  const [tracks, setTracks] = useState<readonly TrackInfo[]>([]);
  useEffect(() => {
    let gone = false;
    listTracks().then((all) => { if (!gone) setTracks(all.filter((t) => !t.deletedAt).slice(0, 4)); }, () => undefined);
    return () => { gone = true; };
  }, []);
  if (tracks.length === 0) return null;
  const open = async (id: string) => {
    try {
      const stored = await loadTrack(id);
      if (stored) await switchTo(stored.doc, stored.revision);
    } catch (error) {
      say(textOf(error), 'bad');
    }
  };
  return (
    <section>
      <h3>Go on with <a href="/tracks/">all my tracks</a></h3>
      <div className="cards cards-small">
        {tracks.map((t) => (
          <button key={t.id} type="button" className="card" onClick={() => void open(t.id)}>
            <Picture svg={t.picture} alt="" ratio={2} />
            <b>{t.title}</b>
            <small>{new Date(t.updatedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

export function New() {
  return (
    <Dialog
      title="Start a track" size="large" about="Everything stays in this browser. There is no account, and nothing is uploaded."
      footer={<><Button icon="open" onClick={() => { openDialog(null); void openFile(); }}>Open a file</Button><span className="foot-gap" /><Button tone="quiet" onClick={closeDialog}>Stay with the open track</Button></>}
    >
      <div className="new">
        <Recent />
        <Blank />
        <ForRulebook />
        <Templates />
      </div>
    </Dialog>
  );
}
