/**
 * PNG files at an exact resolution and of any size.
 *
 * Browsers limit how large a canvas can be, and a 6 m mat at 150 dpi is far beyond that. So the
 * track is drawn in small tiles, and the file is written row by row.
 */
import * as B from '@/core/geometry/bounds';
import type { ImageAsset } from '@/core/document/types';
import type { Scene } from '@/core/scene/nodes';
import { sceneToSvg } from '@/core/export/svg';

const TILE_WIDTH = 2048;
const TILE_HEIGHT = 1024;
/** Chrome packs the file on the thread that also draws the page, so it only gets this many bytes at a time. */
const PORTION = 8_000_000;
/** More pixels than this would take minutes and hundreds of megabytes. */
export const MOST_PIXELS = 400_000_000;

export interface PngOptions {
  readonly dpi: number;
  readonly assets?: Readonly<Record<string, ImageAsset>>;
  readonly transparent?: boolean;
  /** The work goes on when this is done, so the page can draw itself and answer clicks meanwhile. */
  readonly onProgress?: (share: number) => void | Promise<void>;
}

export const pngSize = (scene: Scene, dpi: number): { width: number; height: number } => ({
  width: Math.max(1, Math.round((scene.widthMm / 25.4) * dpi)), height: Math.max(1, Math.round((scene.heightMm / 25.4) * dpi)),
});

let crcTable: Uint32Array | null = null;
function crc32(parts: readonly Uint8Array[]): number {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  let crc = 0xffffffff;
  for (const part of parts) for (let i = 0; i < part.length; i++) crc = crcTable[(crc ^ part[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer>[] {
  const head = new Uint8Array(8);
  new DataView(head.buffer).setUint32(0, data.length);
  for (let i = 0; i < 4; i++) head[4 + i] = type.charCodeAt(i);
  const tail = new Uint8Array(4);
  new DataView(tail.buffer).setUint32(0, crc32([head.subarray(4), data]));
  return [head, data, tail];
}

async function drawTile(svg: string, width: number, height: number, ctx: CanvasRenderingContext2D): Promise<ImageData> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image(width, height);
    image.src = url;
    await image.decode();
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function scenePng(scene: Scene, options: PngOptions): Promise<Blob> {
  const { width, height } = pngSize(scene, options.dpi);
  if (width * height > MOST_PIXELS) throw new Error('This picture would be too large. Choose a lower resolution.');
  const channels = options.transparent ? 4 : 3;
  const mmPerPx = 25.4 / options.dpi;

  const canvas = document.createElement('canvas');
  canvas.width = Math.min(TILE_WIDTH, width);
  canvas.height = Math.min(TILE_HEIGHT, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot draw the picture.');

  const deflate = new CompressionStream('deflate');
  const writer = deflate.writable.getWriter();
  const packed: Uint8Array<ArrayBuffer>[] = [];
  const reading = (async () => {
    const reader = deflate.readable.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      packed.push(...chunk('IDAT', value));
    }
  })();

  for (let top = 0; top < height; top += TILE_HEIGHT) {
    const rows = Math.min(TILE_HEIGHT, height - top);
    const done = (share: number) => options.onProgress?.((top + rows * share) / height);
    const stride = width * channels + 1;
    // The first byte of every row says how it is encoded. 0 is "as it is".
    const band = new Uint8Array(stride * rows);
    for (let left = 0; left < width; left += TILE_WIDTH) {
      const cols = Math.min(TILE_WIDTH, width - left);
      const svg = sceneToSvg(scene, {
        assets: options.assets, transparent: options.transparent, area: B.rect(left * mmPerPx, top * mmPerPx, cols * mmPerPx, rows * mmPerPx),
      }).replace(/ width="[^"]*" height="[^"]*"/, ` width="${cols}" height="${rows}" preserveAspectRatio="none"`);
      const { data } = await drawTile(svg, cols, rows, ctx);
      // Drawing the rows is about half of the work, and packing them is the other half.
      await done((0.5 * left) / width);
      for (let y = 0; y < rows; y++) {
        let to = y * stride + 1 + left * channels;
        for (let from = y * cols * 4, end = from + cols * 4; from < end; from += 4) {
          band[to++] = data[from];
          band[to++] = data[from + 1];
          band[to++] = data[from + 2];
          if (channels === 4) band[to++] = data[from + 3];
        }
      }
    }
    for (let from = 0; from < band.length; from += PORTION) {
      await writer.write(band.subarray(from, from + PORTION));
      await done(0.5 + 0.5 * Math.min(1, (from + PORTION) / band.length));
    }
  }
  await writer.close();
  await reading;

  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  header[9] = channels === 4 ? 6 : 2;
  // Pixels per metre, so that programs open the picture at true size.
  const density = new Uint8Array(9);
  new DataView(density.buffer).setUint32(0, Math.round(options.dpi / 0.0254));
  new DataView(density.buffer).setUint32(4, Math.round(options.dpi / 0.0254));
  density[8] = 1;
  return new Blob([
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ...chunk('IHDR', header), ...chunk('pHYs', density), ...packed, ...chunk('IEND', new Uint8Array(0)),
  ], { type: 'image/png' });
}
