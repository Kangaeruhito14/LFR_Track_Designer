/** Pictures from the person's disk. They are decoded and drawn again, so nothing but pixels gets in. */
import { newId } from '@/core/document/ids';
import { LIMITS } from '@/core/document/parse';
import type { ImageAsset } from '@/core/document/types';

/** Longest side that is kept. Enough to trace a photo or print a logo. */
const MOST_PIXELS = 3000;

export const IMAGE_TYPES = 'image/png,image/jpeg,image/webp';

export class BadImage extends Error {}

const readBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^[^,]*,/, ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

function draw(source: ImageBitmap, width: number, height: number): OffscreenCanvas {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new BadImage('This browser cannot draw the picture.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

function hasAlpha(canvas: OffscreenCanvas): boolean {
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  return false;
}

/**
 * Reads a photo or logo. Drawing it again removes hidden data such as the place a photo was taken,
 * and applies the turn that phones only note down instead of turning the picture.
 */
export async function readImage(file: File): Promise<ImageAsset> {
  if (!IMAGE_TYPES.split(',').includes(file.type)) throw new BadImage('Only PNG, JPEG and WebP pictures can be added.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new BadImage('This picture cannot be read. The file may be damaged.');
  }
  try {
    const k = Math.min(1, MOST_PIXELS / Math.max(bitmap.width, bitmap.height));
    const canvas = draw(bitmap, Math.max(1, Math.round(bitmap.width * k)), Math.max(1, Math.round(bitmap.height * k)));
    // Logos keep their transparent parts and sharp edges. Photos become JPEG, which is much smaller.
    const png = file.type !== 'image/jpeg' && hasAlpha(canvas);
    let blob = await canvas.convertToBlob(png ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.9 });
    if (!png && file.type === 'image/png') {
      const exact = await canvas.convertToBlob({ type: 'image/png' });
      if (exact.size < blob.size * 1.5) blob = exact;
    }
    if (blob.size * 1.34 > LIMITS.assetBytes) throw new BadImage('This picture is too large, even after making it smaller.');
    return {
      id: newId('i'), name: file.name.slice(0, 120), mime: blob.type === 'image/png' ? 'image/png' : 'image/jpeg',
      widthPx: canvas.width, heightPx: canvas.height, data: await readBase64(blob),
    };
  } finally {
    bitmap.close();
  }
}

export async function bitmapOf(asset: ImageAsset): Promise<ImageBitmap> {
  const bytes = Uint8Array.from(atob(asset.data), (c) => c.charCodeAt(0));
  return createImageBitmap(new Blob([bytes], { type: asset.mime }));
}
