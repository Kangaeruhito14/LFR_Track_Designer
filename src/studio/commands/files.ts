/** Opening, adding and saving files, and moving from one track to another. */
import { create } from 'zustand';
import { addElements } from '@/core/document/edit';
import { newId } from '@/core/document/ids';
import { writeDocument } from '@/core/document/parse';
import type { ImageAsset, ImageElement, TrackDocument } from '@/core/document/types';
import { LAYER } from '@/core/document/create';
import { layerFor } from '@/core/document/make';
import type { Vec } from '@/core/geometry/vec';
import { type Drawing, MOST_BYTES, openText } from '@/core/import';
import { thumbnail } from '@/core/export/thumbnail';
import { BadImage, IMAGE_TYPES, readImage } from '@/platform/images';
import { download, fileName, pickFile } from '@/platform/files';
import { isTouch } from '@/platform/screen';
import { addVersion } from '@/storage/versions';
import { ask } from '@/ui/Confirm';
import { say } from '@/ui/messages';
import { beginTrack, saveNow, textOf } from '../state/autosave';
import { currentDoc, edit, get, openDialog } from '../state/store';

/** A drawing from another program that waits for its size. `onto`: it came onto the board, so it probably belongs there. */
export const useImport = create<{ drawing: Drawing | null; name: string; onto: boolean }>(() => ({ drawing: null, name: '', onto: false }));

const TRACK_FILES = '.trackforge,.json,.svg,.txt,image/svg+xml,application/json';

/** Leaves the open track. Nothing is lost without asking. */
export async function switchTo(doc: TrackDocument, revision: number | null, keep = false): Promise<boolean> {
  await saveNow();
  const { state } = get().save;
  if (get().phase === 'ready' && (state === 'failed' || state === 'off' || state === 'conflict') && get().history.past.length > 0) {
    const go = await ask({
      title: 'Leave this track unsaved?', text: 'The latest changes to this track could not be saved. Download it as a file first if you want to keep them.', yes: 'Leave it', danger: true,
    });
    if (!go) return false;
  }
  beginTrack(doc, revision, keep);
  openDialog(null);
  return true;
}

/** A new track of its own, whatever id the file came with. */
export const asNew = (doc: TrackDocument): TrackDocument => ({ ...doc, id: newId('t') });

const isImage = (file: File): boolean => IMAGE_TYPES.split(',').includes(file.type);

/** Opens a track, a drawing or a picture. `onto` when it was dropped or pasted onto the board, and not picked. */
export async function takeFile(file: File, onto = false, at?: Vec): Promise<void> {
  if (isImage(file)) {
    await addPicture(file, 'print', at);
    return;
  }
  if (file.size > MOST_BYTES) {
    say('This file is too large to be a track.', 'bad');
    return;
  }
  const opened = openText(await file.text(), file.name);
  if (opened.kind === 'error') {
    say(opened.message, 'bad');
  } else if (opened.kind === 'drawing') {
    useImport.setState({ drawing: opened.drawing, name: opened.name, onto });
    openDialog('import');
  } else if (await switchTo(asNew(opened.doc), null, true)) {
    say(opened.notes.length > 0 ? `Opened. ${opened.notes.join(' ')}` : `Opened “${opened.doc.title}”.`, opened.notes.length > 0 ? 'bad' : 'good');
  }
}

export async function openFile(): Promise<void> {
  // Phones grey out files whose ending they do not know, so there nothing is filtered.
  const file = await pickFile(isTouch() ? '' : TRACK_FILES);
  if (file) await takeFile(file);
}

export function downloadTrack(): void {
  const doc = currentDoc();
  download(writeDocument(doc), fileName(doc.title, 'trackforge'), 'application/json');
  say('Track file downloaded. Open it on any computer with File, Open.', 'good');
}

/** Ctrl+S: everything is saved already, so the key makes a version to come back to. */
export async function saveVersion(name?: string): Promise<boolean> {
  await saveNow();
  const { state } = get().save;
  if (state === 'off' || state === 'failed') {
    say('This track cannot be saved in this browser. Download it as a file instead.', 'bad', { label: 'Download', run: downloadTrack });
    return false;
  }
  try {
    const doc = currentDoc();
    await addVersion(doc, thumbnail(doc), name ?? `Saved at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
    say('Version saved. Find it under File, Versions.', 'good');
    return true;
  } catch (error) {
    say(textOf(error), 'bad');
    return false;
  }
}

// ── Pictures ──────────────────────────────────────────────────────────────

/** `print`: a logo that is part of the mat. `trace`: a photo to draw over, which never prints. */
export async function addPicture(file: File, use: 'print' | 'trace', at?: Vec): Promise<void> {
  let asset: ImageAsset;
  try {
    asset = await readImage(file);
  } catch (error) {
    say(error instanceof BadImage ? error.message : 'This picture cannot be read.', 'bad');
    return;
  }
  const doc = currentDoc();
  const { widthMm: w, heightMm: h } = doc.board;
  const share = use === 'trace' ? 1 : 0.3;
  const k = Math.min((w * share) / asset.widthPx, (h * share) / asset.heightPx);
  const element: ImageElement = {
    id: newId('e'), type: 'image', assetId: asset.id, x: at?.x ?? w / 2, y: at?.y ?? h / 2,
    widthMm: Math.round(asset.widthPx * k), heightMm: Math.round(asset.heightPx * k), rotation: 0, opacity: use === 'trace' ? 0.45 : 1,
    layerId: use === 'trace' && doc.layers.some((l) => l.id === LAYER.notes) ? LAYER.notes : layerFor(doc, 'image'), name: asset.name,
  };
  // A photo to trace goes under everything else.
  const next = use === 'trace' ? { ...doc, elements: [element, ...doc.elements] } : addElements(doc, [element]);
  edit(use === 'trace' ? 'Add photo' : 'Add picture', { ...next, assets: { ...doc.assets, [asset.id]: asset } }, { select: [element.id] });
}

export async function choosePicture(use: 'print' | 'trace'): Promise<void> {
  const file = await pickFile(IMAGE_TYPES);
  if (file) await addPicture(file, use);
}
