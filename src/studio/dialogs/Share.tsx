/** Sharing without a server: the link itself contains the track. */
import { useEffect, useState } from 'react';
import { writeDocument } from '@/core/document/parse';
import { countOf } from '@/core/units';
import { copyText, fileName } from '@/platform/files';
import { SAFE_LINK_LENGTH, canShare, shareLink } from '@/storage/share';
import { Button } from '@/ui/Button';
import { say } from '@/ui/messages';
import { downloadTrack } from '../commands/files';
import { currentDoc } from '../state/store';
import { Dialog, closeDialog } from '../ui/Dialog';

type Link = { readonly url: string; readonly without: number } | 'making' | 'impossible';

/** Phones can hand the file straight to a chat program. Android passes on text files only, so it is called one. */
const phoneFile = (): File | null => {
  const doc = currentDoc();
  const file = new File([writeDocument(doc)], fileName(doc.title, 'trackforge.txt'), { type: 'text/plain' });
  return navigator.canShare?.({ files: [file] }) ? file : null;
};

export function Share() {
  const [link, setLink] = useState<Link>('making');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!canShare()) {
      setLink('impossible');
      return;
    }
    shareLink(currentDoc(), `${location.origin}/studio/`).then(setLink, () => setLink('impossible'));
  }, []);
  const ready = typeof link === 'object' ? link : null;
  const copy = async () => {
    if (!ready) return;
    if (await copyText(ready.url)) setCopied(true);
    else {
      document.querySelector<HTMLTextAreaElement>('.share-link')?.select();
      say('The browser did not allow copying. The link is selected: press Ctrl+C.', 'bad');
    }
  };
  const file = phoneFile();
  return (
    <Dialog
      title="Share" about="No upload, no account. The whole track is inside the link, in the part that browsers never send to a server."
      footer={<><Button icon="download" onClick={downloadTrack}>Download as a file</Button><span className="foot-gap" /><Button tone="quiet" onClick={closeDialog}>Close</Button></>}
    >
      <div className="share">
        {link === 'impossible' ? <p className="note note-warn">This browser cannot make links. Send the track as a file instead.</p> : (
          <>
            <textarea className="input share-link" readOnly rows={4} aria-label="Link to this track" value={ready?.url ?? 'Making the link…'} onFocus={(e) => e.currentTarget.select()} />
            <div className="buttons">
              <Button tone="primary" icon={copied ? 'check' : 'link'} disabled={!ready} onClick={() => void copy()}>{copied ? 'Copied' : 'Copy the link'}</Button>
              {file && <Button icon="share" onClick={() => void navigator.share({ files: [file], title: currentDoc().title }).catch(() => undefined)}>Send the file…</Button>}
            </div>
            {ready && ready.without > 0 && <p className="note note-warn">{countOf(ready.without, 'picture')} did not fit into the link. The file contains everything.</p>}
            {ready && ready.url.length > SAFE_LINK_LENGTH && <p className="note note-warn">This link has {ready.url.length.toLocaleString()} characters. Some chat and mail programs cut links that long. The file is safer.</p>}
          </>
        )}
        <ul className="plain">
          <li>Everyone who has the link can open the track and change their own copy. Your track stays as it is.</li>
          <li>The link shows the track as it is now. Later changes need a new link.</li>
        </ul>
      </div>
    </Dialog>
  );
}
