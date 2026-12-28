/**
 * Copy and paste, also between tabs, and from drawing programs.
 *
 * What is copied travels as a small track document. A piece that comes from another tab is read by the
 * same parser as a file, because the clipboard can contain anything.
 */
import { createDocument } from '@/core/document/create';
import { type Fragment, copyElements, pasteFragment, removeElements } from '@/core/document/edit';
import { elementBounds } from '@/core/document/bounds';
import { parseDocumentText, writeDocument } from '@/core/document/parse';
import * as B from '@/core/geometry/bounds';
import { moveBy } from '@/core/geometry/transform';
import type { Vec } from '@/core/geometry/vec';
import { countOf } from '@/core/units';
import { say } from '@/ui/messages';
import { currentDoc, edit, get } from '../state/store';
import { switchTool } from '../tools';

const TYPE = 'application/x-trackforge';
/** Figma's "Copy as SVG" puts shapes into the clipboard as the text of an SVG file, and so does Illustrator with "Include SVG code" switched on. */
const SVG_TEXT = /^\s*<(\?xml|!--|!DOCTYPE svg|svg[\s>])/i;

/** `words` is what other programs get to see. */
let kept: { fragment: Fragment; text: string; words: string } | null = null;
let times = 0;

export const hasCopied = (): boolean => kept !== null;

/** Copies the selection. Returns the text for the system clipboard. */
export function copySelection(): string | null {
  const { selection } = get();
  if (selection.size === 0) return null;
  const fragment = copyElements(currentDoc(), selection);
  const text = writeDocument({ ...createDocument({ title: 'Copied' }), layers: currentDoc().layers, elements: fragment.elements, assets: fragment.assets });
  kept = { fragment, text, words: `${countOf(selection.size, 'thing')} from ${currentDoc().title}` };
  times = 0;
  return text;
}

export function cutSelection(): string | null {
  const text = copySelection();
  if (text) edit('Cut', removeElements(currentDoc(), get().selection), { select: [] });
  return text;
}

function boxOf(fragment: Fragment): B.Bounds {
  const alone = { ...createDocument(), elements: fragment.elements, assets: fragment.assets };
  return fragment.elements.reduce((b, e) => B.union(b, elementBounds(alone, e)), B.EMPTY);
}

function put(fragment: Fragment, at?: Vec): void {
  times++;
  const step = Math.max(get().settings.gridMm, 10) * 2 * times;
  let shift = moveBy(step, step);
  if (at) {
    const box = boxOf(fragment);
    if (!B.isEmpty(box)) {
      const c = B.center(box);
      shift = moveBy(Math.round(at.x - c.x), Math.round(at.y - c.y));
    }
  }
  const pasted = pasteFragment(currentDoc(), fragment, shift);
  if (pasted.ids.size === 0) {
    say('Nothing could be pasted. Things that sit on a line need that line.', 'bad');
    return;
  }
  edit('Paste', pasted.doc, { select: pasted.ids });
  switchTool('select');
}

/** Pastes what was copied in this tab. */
export function pasteKept(at?: Vec): void {
  if (kept) put(kept.fragment, at);
  else say('Copy something first.');
}

/** Pastes text from the system clipboard. Returns false when it is not a piece of a track. */
export function pasteText(text: string): boolean {
  if (kept && text === kept.text) {
    put(kept.fragment);
    return true;
  }
  const parsed = parseDocumentText(text);
  if (!parsed.ok || parsed.doc.elements.length === 0) return false;
  put({ elements: parsed.doc.elements, assets: parsed.doc.assets });
  return true;
}

export function duplicate(): void {
  const { selection, settings } = get();
  if (selection.size === 0) return;
  const step = Math.max(settings.gridMm, 10) * 2;
  const { doc, ids } = pasteFragment(currentDoc(), copyElements(currentDoc(), selection), moveBy(step, step));
  edit('Duplicate', doc, { select: ids });
}

/** Connects the browser's own copy, cut and paste to the board. */
export function startClipboard(others: { isBusy(event: ClipboardEvent): boolean; onFiles(files: readonly File[]): void }): () => void {
  const copy = (event: ClipboardEvent) => {
    if (others.isBusy(event) || !event.clipboardData) return;
    const text = event.type === 'cut' ? cutSelection() : copySelection();
    if (!text || !kept) return;
    event.clipboardData.setData(TYPE, text);
    event.clipboardData.setData('text/plain', kept.words);
    event.preventDefault();
  };
  const paste = (event: ClipboardEvent) => {
    if (others.isBusy(event) || !event.clipboardData) return;
    const files = [...event.clipboardData.files];
    if (files.length > 0) {
      event.preventDefault();
      others.onFiles(files);
      return;
    }
    const text = event.clipboardData.getData(TYPE);
    const words = event.clipboardData.getData('text/plain');
    if (text) {
      event.preventDefault();
      if (!pasteText(text)) say('The clipboard holds nothing that can go on a track.', 'bad');
    } else if (kept && words === kept.words) {
      // Some clipboard managers only keep plain words. These say what was copied here last.
      event.preventDefault();
      pasteKept();
    } else if (SVG_TEXT.test(words)) {
      event.preventDefault();
      others.onFiles([new File([words], 'Pasted drawing.svg', { type: 'image/svg+xml' })]);
    }
  };
  document.addEventListener('copy', copy);
  document.addEventListener('cut', copy);
  document.addEventListener('paste', paste);
  return () => {
    document.removeEventListener('copy', copy);
    document.removeEventListener('cut', copy);
    document.removeEventListener('paste', paste);
  };
}
