/** The page "My tracks": what is saved in this browser, the bin, and backups. */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TrackInfo } from '@/storage/tracks';
import { Confirm } from '@/ui/Confirm';
import { Icon } from '@/ui/Icon';
import { Toasts } from '@/ui/Toasts';
import { startTips } from '@/ui/tips';
import { Card } from './Card';
import { Safety, chooseFiles } from './Safety';
import { addFiles, destroy, startList, useList } from './list';
import '@/ui/ui.css';
import './tracks.css';

/** Searching and sorting only help when there is something to look through. */
const MANY = 7;

const ORDERS = {
  changed: { name: 'Last changed', by: (a: TrackInfo, b: TrackInfo) => b.updatedAt.localeCompare(a.updatedAt) },
  name: { name: 'Name', by: (a: TrackInfo, b: TrackInfo) => a.title.localeCompare(b.title, undefined, { numeric: true }) },
  size: { name: 'Largest board', by: (a: TrackInfo, b: TrackInfo) => b.widthMm * b.heightMm - a.widthMm * a.heightMm },
} as const;
type Order = keyof typeof ORDERS;

/** Track files can be dropped anywhere on the page. */
function useDrop(): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setOver(true);
    };
    const onLeave = (e: DragEvent) => { if (!e.relatedTarget) setOver(false); };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setOver(false);
      void addFiles([...(e.dataTransfer?.files ?? [])]);
    };
    addEventListener('dragover', onOver);
    addEventListener('dragleave', onLeave);
    addEventListener('drop', onDrop);
    return () => {
      removeEventListener('dragover', onOver);
      removeEventListener('dragleave', onLeave);
      removeEventListener('drop', onDrop);
    };
  }, []);
  return over;
}

function Empty({ bin, searching }: { bin: boolean; searching: boolean }) {
  if (searching) return <p className="nothing">No track has this name.</p>;
  if (bin) return <p className="nothing">The bin is empty.</p>;
  return (
    <div className="nothing">
      <h2>No tracks yet</h2>
      <p>Start one in the studio, and it appears here by itself.</p>
      <p className="actions"><a className="button button-main" href="/studio/">Start a track</a><a className="button" href="/templates/">See the templates</a></p>
    </div>
  );
}

export function Tracks() {
  const { all, parts, error } = useList();
  const [bin, setBin] = useState(false);
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<Order>('changed');
  const over = useDrop();
  useEffect(startList, []);
  useEffect(startTips, []);

  const [tracks, binned] = useMemo(() => [all?.filter((t) => !t.deletedAt) ?? [], all?.filter((t) => t.deletedAt) ?? []], [all]);
  const place = bin ? binned : tracks;
  const many = place.length >= MANY;
  const words = many ? search.trim().toLocaleLowerCase() : '';
  const shown = place.filter((t) => t.title.toLocaleLowerCase().includes(words)).sort(ORDERS[many ? order : 'changed'].by);

  return (
    <div className="tracks" aria-busy={all === null}>
      <div className="list-bar">
        <div className="places" role="group" aria-label="Show">
          <button type="button" aria-pressed={!bin} onClick={() => setBin(false)}>Tracks <small>{all ? tracks.length : ''}</small></button>
          <button type="button" aria-pressed={bin} onClick={() => setBin(true)}>Bin <small>{all ? binned.length : ''}</small></button>
        </div>
        {many && (
          <>
            <label className="find"><Icon name="search" size={16} /><input type="search" className="input" placeholder="Find a track" aria-label="Find a track" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
            <label className="select"><span className="visually-hidden">Order</span>
              <select value={order} onChange={(e) => setOrder(e.target.value as Order)}>{Object.entries(ORDERS).map(([id, o]) => <option key={id} value={id}>{o.name}</option>)}</select>
              <Icon name="down" size={14} />
            </label>
          </>
        )}
        <span className="gap" />
        {bin && binned.length > 0 && <button type="button" className="button button-small" onClick={() => void destroy(binned)}>Empty the bin</button>}
        {!bin && <button type="button" className="button button-small" onClick={() => void chooseFiles()}>Add files</button>}
        {!bin && <a className="button button-main button-small" href="/studio/">New track</a>}
      </div>

      {error && <p className="trouble" role="alert"><b>Your tracks cannot be read.</b> {error} You can still draw in the studio and download your track as a file.</p>}
      {all && !error && shown.length === 0 && <Empty bin={bin} searching={words !== ''} />}
      {shown.length > 0 && <ul className="track-list">{shown.map((t) => <Card key={t.id} track={t} />)}</ul>}
      {all && !error && <Safety holds={{ tracks: tracks.length, parts }} />}
      {over && <div className="drop-here" aria-hidden="true"><p>Drop track files here</p></div>}

      {/* Windows and messages belong to no page, so they are kept away from the styles of the text around the list. */}
      {createPortal(<div className="app tracks-top"><Confirm /><Toasts /></div>, document.body)}
    </div>
  );
}
