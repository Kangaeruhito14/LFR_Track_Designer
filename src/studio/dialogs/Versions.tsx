/** Earlier states of the open track. */
import { useCallback, useEffect, useState } from 'react';
import { type Version, deleteVersion, listVersions, loadVersion } from '@/storage/versions';
import { Button, IconButton } from '@/ui/Button';
import { ask } from '@/ui/Confirm';
import { Picture } from '@/ui/Picture';
import { say } from '@/ui/messages';
import { saveVersion } from '../commands/files';
import { textOf } from '../state/autosave';
import { currentDoc, edit, zoomToFit } from '../state/store';
import { Dialog, closeDialog } from '../ui/Dialog';

const when = (iso: string): string => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Goes back as a normal step, so that going back can be undone, too. */
async function goBackTo(version: Version): Promise<void> {
  const doc = await loadVersion(version.id);
  if (!doc) {
    say('This version cannot be read.', 'bad');
    return;
  }
  const { id, createdAt } = currentDoc();
  edit('Go back to a version', { ...doc, id, createdAt });
  zoomToFit();
  closeDialog();
  say(`Back to the version from ${when(version.savedAt)}. Undo brings the newer one back.`, 'good');
}

export function Versions() {
  const [versions, setVersions] = useState<readonly Version[] | { readonly failed: string } | null>(null);
  const [name, setName] = useState('');
  const refresh = useCallback(() => {
    listVersions(currentDoc().id).then(setVersions, (error) => setVersions({ failed: textOf(error) }));
  }, []);
  useEffect(refresh, [refresh]);
  const ratio = currentDoc().board.widthMm / currentDoc().board.heightMm;

  const add = async () => {
    if (await saveVersion(name.trim() || undefined)) setName('');
    refresh();
  };
  const remove = async (v: Version) => {
    if (!(await ask({ title: 'Delete this version?', text: `“${v.name ?? when(v.savedAt)}” cannot be brought back.`, yes: 'Delete version', danger: true }))) return;
    await deleteVersion(v.id).catch((error) => say(textOf(error), 'bad'));
    refresh();
  };
  return (
    <Dialog title="Versions" about="A version is kept every few minutes while you work, and whenever you save one yourself. They are stored in this browser only." size="medium">
      <form className="version-new" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <input className="input" aria-label="Name for this version" placeholder="Name, for example “Before the second loop”" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" tone="primary">Save this version</Button>
      </form>
      {versions === null ? <p className="note">Loading…</p> : 'failed' in versions ? <p className="note note-warn">The versions of this track could not be read. {versions.failed}</p> : versions.length === 0 ? <p className="empty">There are no versions of this track yet.</p> : (
        <ul className="versions">
          {versions.map((v) => (
            <li key={v.id}>
              <Picture svg={v.picture} alt="" ratio={ratio} />
              <span><b>{v.name ?? 'Kept automatically'}</b><small>{when(v.savedAt)}</small></span>
              <Button small onClick={() => void goBackTo(v)}>Go back to this</Button>
              <IconButton icon="trash" label="Delete this version" tip="left" onClick={() => void remove(v)} />
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
