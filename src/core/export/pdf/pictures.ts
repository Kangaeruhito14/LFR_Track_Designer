/** Pictures inside a PDF. JPEG files go in as they are. Everything else goes in as plain pixels. */
import type { ImageAsset } from '../../document/types';
import type { TextNode } from '../../scene/nodes';
import type { PdfFile } from './file';

/** Pixels, row by row from the top. Three bytes of colour each, and one byte of opacity when present. */
export interface Pixels {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly rgb: Uint8Array<ArrayBuffer>;
  readonly alpha?: Uint8Array<ArrayBuffer>;
}

/** Text drawn as a picture. The anchor is the point the text is placed by, measured from the top left. */
export interface TextPicture extends Pixels {
  readonly widthMm: number;
  readonly heightMm: number;
  readonly anchorX: number;
  readonly anchorY: number;
}

/** What only a browser can do. Without it, such pictures and texts are left out, and `skipped` says so. */
export interface PdfHelpers {
  readonly decodeImage?: (asset: ImageAsset) => Promise<Pixels | null>;
  readonly drawText?: (node: TextNode) => Promise<TextPicture | null>;
}

export function fromBase64(data: string): Uint8Array<ArrayBuffer> {
  const raw = atob(data);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Size and colours of a JPEG, or null when a PDF reader could show it differently from a browser. */
export function plainJpeg(data: Uint8Array): { widthPx: number; heightPx: number; colors: 1 | 3 } | null {
  if (data[0] !== 0xff || data[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < data.length) {
    if (data[i] !== 0xff) return null;
    const kind = data[i + 1];
    if (kind === 0xff) {
      i++;
      continue;
    }
    const length = (data[i + 2] << 8) | data[i + 3];
    if (length < 2) return null;
    // A camera photo can carry "turn me by 90°", which PDF readers ignore.
    if (kind === 0xe1 && String.fromCharCode(...data.subarray(i + 4, i + 8)) === 'Exif') return null;
    if (kind >= 0xc0 && kind <= 0xcf && kind !== 0xc4 && kind !== 0xc8 && kind !== 0xcc) {
      const colors = data[i + 9];
      if (data[i + 4] !== 8 || (colors !== 1 && colors !== 3)) return null;
      return { heightPx: (data[i + 5] << 8) | data[i + 6], widthPx: (data[i + 7] << 8) | data[i + 8], colors };
    }
    i += 2 + length;
  }
  return null;
}

export async function writePixels(file: PdfFile, p: Pixels): Promise<number> {
  const size = `/Width ${p.widthPx} /Height ${p.heightPx} /BitsPerComponent 8`;
  const mask = p.alpha ? await file.stream(`/Type /XObject /Subtype /Image ${size} /ColorSpace /DeviceGray`, p.alpha) : null;
  return file.stream(`/Type /XObject /Subtype /Image ${size} /ColorSpace /DeviceRGB${mask ? ` /SMask ${mask} 0 R` : ''}`, p.rgb);
}

/** Writes a picture and returns its object number, or null when it could not be read. */
export async function writeImage(file: PdfFile, asset: ImageAsset, helpers: PdfHelpers): Promise<number | null> {
  if (asset.mime === 'image/jpeg') {
    const data = fromBase64(asset.data);
    const jpeg = plainJpeg(data);
    if (jpeg) {
      return file.stream(
        `/Type /XObject /Subtype /Image /Width ${jpeg.widthPx} /Height ${jpeg.heightPx} /BitsPerComponent 8 /ColorSpace /${jpeg.colors === 1 ? 'DeviceGray' : 'DeviceRGB'} /Filter /DCTDecode`,
        data, { packed: true },
      );
    }
  }
  const pixels = await helpers.decodeImage?.(asset);
  return pixels ? writePixels(file, pixels) : null;
}
