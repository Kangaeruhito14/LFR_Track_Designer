/** The two things the PDF writer cannot do without a browser: open pictures, and draw other scripts. */
import type { PdfHelpers, Pixels } from '@/core/export/pdf/pictures';
import { LINE_HEIGHT, TEXT_FONT } from '@/core/text';
import { bitmapOf } from './images';

function split(ctx: OffscreenCanvasRenderingContext2D, width: number, height: number): Pixels {
  const { data } = ctx.getImageData(0, 0, width, height);
  const rgb = new Uint8Array(width * height * 3);
  const alpha = new Uint8Array(width * height);
  let opaque = true;
  for (let i = 0, j = 0, k = 0; k < alpha.length; i += 4, j += 3, k++) {
    rgb[j] = data[i];
    rgb[j + 1] = data[i + 1];
    rgb[j + 2] = data[i + 2];
    alpha[k] = data[i + 3];
    if (data[i + 3] < 255) opaque = false;
  }
  return { widthPx: width, heightPx: height, rgb, ...(opaque ? {} : { alpha }) };
}

const surface = (width: number, height: number): OffscreenCanvasRenderingContext2D | null =>
  new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });

export const browserPdfHelpers: PdfHelpers = {
  async decodeImage(asset) {
    const bitmap = await bitmapOf(asset);
    const ctx = surface(bitmap.width, bitmap.height);
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return split(ctx, ctx.canvas.width, ctx.canvas.height);
  },

  /** The built-in PDF fonts only know Latin letters. Bengali, for example, is drawn with the system's font. */
  async drawText(node) {
    const measure = surface(1, 1);
    if (!measure) return null;
    const lines = node.text.split('\n');
    // 300 dots per inch, or less for very large letters.
    const pxPerMm = Math.min(300 / 25.4, 400 / node.sizeMm);
    const size = node.sizeMm * pxPerMm;
    const font = `${node.bold ? 700 : 400} ${size}px ${TEXT_FONT}`;
    measure.font = font;
    const pad = Math.ceil(size * 0.4);
    const width = Math.ceil(Math.max(...lines.map((l) => measure.measureText(l).width))) + 2 * pad;
    const height = Math.ceil(size * LINE_HEIGHT * lines.length) + 2 * pad;
    if (width * height > 40_000_000) return null;
    const ctx = surface(width, height);
    if (!ctx) return null;
    ctx.font = font;
    ctx.fillStyle = node.color;
    ctx.textAlign = node.align === 'middle' ? 'center' : node.align === 'end' ? 'right' : 'left';
    const x = node.align === 'middle' ? width / 2 : node.align === 'end' ? width - pad : pad;
    const y = pad + size;
    lines.forEach((l, i) => ctx.fillText(l, x, y + i * size * LINE_HEIGHT));
    return { ...split(ctx, width, height), widthMm: width / pxPerMm, heightMm: height / pxPerMm, anchorX: x / pxPerMm, anchorY: y / pxPerMm };
  },
};
