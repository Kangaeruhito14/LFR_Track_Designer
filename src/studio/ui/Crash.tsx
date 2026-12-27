/** Shown when the program itself fails. The track is not lost: it was saved with the last change. */
import { Component, type ReactNode } from 'react';
import { writeDocument } from '@/core/document/parse';
import { download, fileName } from '@/platform/files';
import { Button } from '@/ui/Button';
import { currentDoc } from '../state/store';

function rescue(): void {
  const doc = currentDoc();
  download(writeDocument(doc), fileName(doc.title, 'trackforge'), 'application/json');
}

export class Crash extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash" role="alert">
        <h1>The studio ran into an error</h1>
        <p>This is a fault in the program, not in your track. Everything up to your last change is saved in this browser. You can also keep a copy as a file.</p>
        <div className="buttons">
          <Button tone="primary" onClick={() => location.reload()}>Open the studio again</Button>
          <Button icon="download" onClick={rescue}>Download the track</Button>
        </div>
      </div>
    );
  }
}
