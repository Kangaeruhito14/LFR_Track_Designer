/** Printed pages as a PDF file, at true size. */
import type { ImageAsset } from '../../document/types';
import * as B from '../../geometry/bounds';
import type { Page } from '../../print/page';
import type { ImageNode, Scene, SceneNode, TextNode } from '../../scene/nodes';
import { trimNumber } from '../../units';
import { PdfFile, bytesOf } from './file';
import { num, paint } from './paint';
import { type PdfHelpers, type TextPicture, writeImage, writePixels } from './pictures';
import { toWinAnsi, unicodeString } from './strings';

export type { PdfHelpers, Pixels, TextPicture } from './pictures';

/** Points per millimetre. */
const POINT = 72 / 25.4;
/** The largest page side that every program understands, in points. */
const LARGEST = 14400;

export interface PdfOptions {
  readonly title: string;
  readonly author?: string;
  readonly date: Date;
  readonly assets?: Readonly<Record<string, ImageAsset>>;
  readonly helpers?: PdfHelpers;
  /** Called after each page. Throw from it to stop. */
  readonly onPage?: (done: number, total: number) => void | Promise<void>;
}

export interface PdfResult {
  readonly bytes: Uint8Array<ArrayBuffer>;
  /** Pictures and texts that could not be put into the file. */
  readonly skipped: number;
}

const refs = (names: ReadonlyMap<string, number>): string => [...names].map(([name, id]) => `/${name} ${id} 0 R`).join(' ');

export async function pagesToPdf(pages: readonly Page[], scene: Scene, options: PdfOptions): Promise<PdfResult> {
  const file = new PdfFile();
  const [root, tree, sceneId] = [file.reserve(), file.reserve(), file.reserve()];
  const [boardResources, pageResources] = [file.reserve(), file.reserve()];
  const fonts = new Map([['R', 'Helvetica'], ['B', 'Helvetica-Bold']].map(([name, font]) =>
    [name, file.object(`<< /Type /Font /Subtype /Type1 /BaseFont /${font} /Encoding /WinAnsiEncoding >>`)]));

  const showsBoard = pages.some((p) => p.view);
  const everything = [...(showsBoard ? scene.nodes : []), ...pages.flatMap((p) => p.marks)];
  const { prepared, pictures, skipped } = await prepare(file, everything, options);
  const opacities = new Set<number>();

  // The board is stored once, and every page looks at a part of it. That keeps large prints small.
  if (showsBoard) {
    const size = `${num(scene.widthMm)} ${num(scene.heightMm)}`;
    const background = paint([{
      kind: 'shape', id: '', fill: scene.background,
      contours: [{ closed: true, segs: rectangle(scene.widthMm, scene.heightMm) }],
    }], prepared, opacities);
    await file.stream(
      `/Type /XObject /Subtype /Form /BBox [0 0 ${size}] /Resources ${boardResources} 0 R`,
      bytesOf(`${background}\n${paint(scene.nodes, prepared, opacities)}`), { id: sceneId },
    );
  } else file.object('null', sceneId);

  const kids: number[] = [];
  for (const [i, page] of pages.entries()) {
    const unit = Math.max(1, Math.ceil((Math.max(page.widthMm, page.heightMm) * POINT) / LARGEST));
    const k = POINT / unit;
    const [w, h] = [page.widthMm * k, page.heightMm * k];
    const commands = [`${trimNumber(k, 9)} 0 0 ${trimNumber(-k, 9)} 0 ${trimNumber(h, 6)} cm`];
    const v = page.view;
    if (v) {
      const s = trimNumber(v.scale, 9);
      commands.push(
        'q', `${num(v.x)} ${num(v.y)} ${num(B.width(v.area) * v.scale)} ${num(B.height(v.area) * v.scale)} re W n`,
        `${s} 0 0 ${s} ${trimNumber(v.x - v.area.minX * v.scale, 6)} ${trimNumber(v.y - v.area.minY * v.scale, 6)} cm`, '/S Do', 'Q',
      );
    }
    commands.push(paint(page.marks, prepared, opacities));
    const content = await file.stream('', bytesOf(commands.join('\n')));
    const box = (b: B.Bounds) => `[${[b.minX * k, h - b.maxY * k, b.maxX * k, h - b.minY * k].map((x) => trimNumber(x, 4)).join(' ')}]`;
    kids.push(file.object(
      `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${trimNumber(w, 4)} ${trimNumber(h, 4)}]`
      + (page.trim ? ` /TrimBox ${box(page.trim.area)} /BleedBox ${box(B.expand(page.trim.area, page.trim.bleedMm))}` : '')
      + `${unit > 1 ? ` /UserUnit ${unit}` : ''} /Resources ${pageResources} 0 R /Contents ${content} 0 R >>`,
    ));
    await options.onPage?.(i + 1, pages.length);
  }

  const states = [...opacities].map((v) => `/O${v} << /ca ${v / 1000} /CA ${v / 1000} >>`).join(' ');
  const shared = `/Font << ${refs(fonts)} >> /ExtGState << ${states} >>`;
  file.object(`<< ${shared} /XObject << ${refs(pictures)} >> >>`, boardResources);
  file.object(`<< ${shared} /XObject << ${refs(pictures)} /S ${sceneId} 0 R >> >>`, pageResources);

  file.object(`<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((id) => `${id} 0 R`).join(' ')}] >>`, tree);
  const labels = pages.map((p, i) => `${i} << /P ${unicodeString(p.label)} >>`).join(' ');
  // Asks the reader to print at 100 % instead of fitting the page to the paper.
  file.object(
    `<< /Type /Catalog /Pages ${tree} 0 R /PageLabels << /Nums [${labels}] >> /ViewerPreferences << /PrintScaling /None /DisplayDocTitle true >> >>`, root,
  );
  const stamp = options.date.toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const info = file.object(
    `<< /Title ${unicodeString(options.title)}${options.author ? ` /Author ${unicodeString(options.author)}` : ''} /Creator (TrackForge) /Producer (TrackForge) /CreationDate (D:${stamp}Z) >>`,
  );
  return { bytes: file.finish(root, info), skipped };
}

function rectangle(w: number, h: number) {
  const p = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
  return p.map((a, i) => ({ kind: 'line' as const, a, b: p[(i + 1) % 4] }));
}

/** Writes every picture, and every text that the built-in fonts cannot show. */
async function prepare(file: PdfFile, nodes: readonly SceneNode[], options: PdfOptions) {
  const pictures = new Map<string, number>();
  const images = new Map<string, string>();
  const texts = new Map<TextNode, { name: string; picture: TextPicture }>();
  let skipped = 0;
  for (const node of nodes) {
    if (node.kind === 'image' && !images.has(node.assetId)) {
      const id = await imageOf(file, node, options);
      if (id === null) skipped++;
      else {
        images.set(node.assetId, `I${pictures.size}`);
        pictures.set(`I${pictures.size}`, id);
      }
    } else if (node.kind === 'text' && node.text.split('\n').some((line) => toWinAnsi(line) === null)) {
      const picture = await options.helpers?.drawText?.(node);
      if (!picture) skipped++;
      else {
        const name = `T${pictures.size}`;
        pictures.set(name, await writePixels(file, picture));
        texts.set(node, { name, picture });
      }
    }
  }
  return { prepared: { images, texts }, pictures, skipped };
}

async function imageOf(file: PdfFile, node: ImageNode, options: PdfOptions): Promise<number | null> {
  const { assets } = options;
  return assets && Object.hasOwn(assets, node.assetId) ? writeImage(file, assets[node.assetId], options.helpers ?? {}) : null;
}
