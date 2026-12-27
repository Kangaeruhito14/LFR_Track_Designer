/** Where a track begins: an empty board, a template, or something made earlier. */
import { useEffect, useMemo, useState } from 'react';
import { BOARD_PRESETS, createDocument } from '@/core/document/create';
import type { TrackDocument } from '@/core/document/types';
import { thumbnail } from '@/core/export/thumbnail';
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

function begin(widthMm: number, heightMm: number, dark: boolean): void {
  const doc = createDocument({ widthMm, heightMm });
  const colours: Partial<TrackDocument> = dark ? { board: { ...doc.board, color: '#000000' }, line: { ...doc.line, color: '#ffffff' } } : {};
  void switchTo({ ...doc, ...colours, displayUnit: get().settings.unit }, null);
}

function Blank() {
  const [size, setSize] = useState({ w: 2400, h: 1200 });
  const [style, setStyle] = useState<'light' | 'dark'>('light');
  return (
    <section className="new-blank">
      <h3>Empty board</h3>
      <Segmented bare label="Colours" value={style} options={[{ value: 'light', label: 'Black line on white' }, { value: 'dark', label: 'White line on black' }]} onChange={setStyle} />
      <div className={`boards boards-${style}`}>
        {BOARD_PRESETS.map((b) => (
          <button key={b.id} type="button" className="board-choice" onClick={() => begin(b.widthMm, b.heightMm, style === 'dark')}>
            <svg viewBox={`0 0 ${LARGEST} 4000`} preserveAspectRatio="xMinYMax meet" aria-hidden="true"><rect x={0} y={4000 - b.heightMm} width={b.widthMm} height={b.heightMm} /></svg>
            <span><b>{b.label}</b><small>{b.detail}</small></span>
          </button>
        ))}
      </div>
      <div className="fields new-size">
        <NumberField label="Width" value={size.w} min={50} max={50000} step={100} onChange={(w) => setSize({ ...size, w })} />
        <NumberField label="Height" value={size.h} min={50} max={50000} step={100} onChange={(h) => setSize({ ...size, h })} />
        <Button onClick={() => begin(size.w, size.h, style === 'dark')}>Start with this size</Button>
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
        <Templates />
      </div>
    </Dialog>
  );
}
