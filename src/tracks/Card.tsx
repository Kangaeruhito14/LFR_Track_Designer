/** One saved track: its picture, its name, and what can be done with it. */
import { type MouseEvent, useState } from 'react';
import type { TrackInfo } from '@/storage/tracks';
import { IconButton } from '@/ui/Button';
import type { IconName } from '@/ui/Icon';
import { Picture } from '@/ui/Picture';
import { bin, copy, destroy, downloadOne, putBack, rename } from './list';
import { timeLeft, when } from './words';

/** The card disappears with the action, so the focus moves to its neighbour. */
async function leave(event: MouseEvent<HTMLElement>, action: () => Promise<void>): Promise<void> {
  const card = event.currentTarget.closest('li');
  const next = card?.nextElementSibling ?? card?.previousElementSibling;
  await action();
  if (!card?.isConnected) next?.querySelector<HTMLElement>('h2 a, button')?.focus();
}

function Name({ track, onDone }: { track: TrackInfo; onDone: () => void }) {
  const save = async (text: string) => {
    const title = text.trim().slice(0, 120);
    // The field stays until the list knows the new name, or the old one would come back for a moment.
    if (title && title !== track.title) await rename(track, title);
    onDone();
  };
  return (
    <input
      className="input" aria-label="Name of the track" defaultValue={track.title} maxLength={120} autoFocus onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => void save(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') onDone();
      }}
    />
  );
}

export function Card({ track }: { track: TrackInfo }) {
  const [naming, setNaming] = useState(false);
  const { title, deletedAt } = track;
  const address = `/studio/?id=${encodeURIComponent(track.id)}`;
  const picture = track.picture ? <Picture svg={track.picture} alt="" ratio={1.5} /> : <span className="picture track-blank">Too detailed for a small picture</span>;
  const button = (icon: IconName, label: string, run: (e: MouseEvent<HTMLElement>) => unknown) => <IconButton icon={icon} label={label} aria-label={`${label}: ${title}`} onClick={run} />;
  return (
    <li className={deletedAt ? 'track is-binned' : 'track'}>
      {deletedAt ? <div className="track-picture">{picture}</div> : <a className="track-picture" href={address} tabIndex={-1} aria-hidden="true">{picture}</a>}
      {naming ? <Name track={track} onDone={() => setNaming(false)} /> : <h2>{deletedAt ? title : <a href={address}>{title}</a>}</h2>}
      <p>{track.widthMm} × {track.heightMm} mm<br />{deletedAt ? timeLeft(deletedAt) : `changed ${when(track.updatedAt)}`}</p>
      {deletedAt ? (
        <div className="track-actions">
          {button('undo', 'Put back', (e) => leave(e, () => putBack(track)))}
          {button('trash', 'Delete for good', (e) => leave(e, () => destroy([track])))}
        </div>
      ) : (
        <div className="track-actions">
          {button('pen', 'Rename', () => setNaming(true))}
          {button('copy', 'Duplicate', () => copy(track))}
          {button('download', 'Download track file', () => downloadOne(track))}
          {button('trash', 'Move to the bin', (e) => leave(e, () => bin(track)))}
        </div>
      )}
    </li>
  );
}
