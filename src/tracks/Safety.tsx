/** Backups, how safe the storage of this browser is, and the way to delete everything. */
import { useEffect, useState } from 'react';
import { pickFiles } from '@/platform/files';
import type { Amount } from '@/storage/backup';
import { say } from '@/ui/messages';
import { addFiles, backUp, removeEverything } from './list';
import { bytes } from './words';

export const chooseFiles = async (): Promise<void> => {
  // Phones grey out files whose ending they do not know, so nothing is filtered.
  const files = await pickFiles('');
  if (files.length > 0) await addFiles(files);
};

interface Storage {
  readonly used: number;
  /** The browser has promised not to clear this website by itself. */
  readonly kept: boolean;
}

export function Safety({ holds }: { holds: Amount }) {
  const [storage, setStorage] = useState<Storage | null>(null);
  const look = async () => {
    // Older browsers, and pages without https, cannot answer.
    if (!navigator.storage?.estimate) return;
    setStorage({ used: (await navigator.storage.estimate()).usage ?? 0, kept: (await navigator.storage.persisted?.()) ?? false });
  };
  useEffect(() => { look().catch(() => undefined); }, [holds.tracks, holds.parts]);

  const keep = async () => {
    const kept = await navigator.storage.persist();
    say(kept ? 'The browser will keep everything until you delete it.' : 'The browser did not agree. It decides by itself; installing TrackForge or adding a bookmark often changes that.', kept ? 'good' : 'bad');
    await look();
  };

  return (
    <section className="safety">
      <div>
        <h2>Make a backup</h2>
        <p>Your tracks and your own parts exist only in this browser, on this device. A backup is one file with all of them. This page reads it on any computer, and never replaces what is there already.</p>
        <p className="actions">
          <button type="button" className="button button-small" disabled={holds.tracks + holds.parts === 0} onClick={() => void backUp()}>Download a backup</button>
          <button type="button" className="button button-small" onClick={() => void chooseFiles()}>Read a backup</button>
        </p>
      </div>
      {storage && (
        <div>
          <h2>Room in this browser</h2>
          <p>TrackForge takes {bytes(storage.used)} here. {storage.kept
            ? 'The browser has agreed to keep it until you delete it yourself.'
            : 'When the disk is nearly full, browsers may clear websites that were not used for a long time.'}</p>
          {!storage.kept && <p className="actions"><button type="button" className="button button-small" onClick={() => void keep()}>Ask the browser to keep it</button></p>}
        </div>
      )}
      <div>
        <h2>Delete everything</h2>
        <p>Removes all tracks, parts, versions and settings from this browser, for example on a computer that is not yours. <a href="/privacy/">What is stored, and where</a></p>
        <p className="actions"><button type="button" className="button button-small button-danger" onClick={() => void removeEverything()}>Delete everything…</button></p>
      </div>
    </section>
  );
}
