/**
 * A link that contains the whole track.
 *
 * The track is behind the `#`. Browsers never send that part of an address to a server, so the
 * link works without storing anything anywhere. Whoever has the link has the track.
 */
import { LIMITS, type ParseResult, parseDocumentText } from '@/core/document/parse';
import type { TrackDocument } from '@/core/document/types';

const KEY = 'track=';
/** Unpacked size above which a link is refused. A few bytes can unpack into gigabytes. */
const MOST_BYTES = 8_000_000;
/** Links longer than this get cut off by chat and mail programs. */
export const SAFE_LINK_LENGTH = 8000;

export const canShare = (): boolean => typeof CompressionStream !== 'undefined';

function toBase64Url(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** Pictures are far too large for a link, so they stay behind. `without` says how many. */
export async function shareLink(doc: TrackDocument, studioUrl: string): Promise<{ url: string; without: number }> {
  const elements = doc.elements.filter((e) => e.type !== 'image');
  const slim: TrackDocument = { ...doc, elements, assets: {} };
  const packed = new Response(new Blob([JSON.stringify(slim)]).stream().pipeThrough(new CompressionStream('deflate-raw')));
  const url = `${studioUrl.replace(/#.*$/, '')}#${KEY}${toBase64Url(new Uint8Array(await packed.arrayBuffer()))}`;
  return { url, without: doc.elements.length - elements.length };
}

export const hasSharedTrack = (hash: string): boolean => hash.replace(/^#/, '').startsWith(KEY);

export async function readSharedTrack(hash: string): Promise<ParseResult> {
  const broken: ParseResult = { ok: false, error: 'This link is damaged. Part of it may have been cut off when it was copied.' };
  const packed = hash.replace(/^#/, '').slice(KEY.length);
  if (!/^[A-Za-z0-9_-]+$/.test(packed) || packed.length > LIMITS.assetBytes) return broken;
  try {
    const reader = new Blob([fromBase64Url(packed)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MOST_BYTES) {
        await reader.cancel();
        return { ok: false, error: 'The track in this link is too large.' };
      }
      chunks.push(value);
    }
    return parseDocumentText(await new Blob(chunks).text());
  } catch {
    return broken;
  }
}
