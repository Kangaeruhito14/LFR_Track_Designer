/**
 * A printed page: a window onto the board, and marks around it.
 *
 * Both the PDF and the preview on screen are drawn from this, so the preview is the print. Marks are
 * scene nodes in page millimetres, measured from the top left corner of the paper.
 */
import type { ImageAsset } from '../document/types';
import { svgBody } from '../export/svg';
import type { Bounds } from '../geometry/bounds';
import * as B from '../geometry/bounds';
import type { Scene, SceneNode } from '../scene/nodes';
import { trimNumber } from '../units';

export interface View {
  /** The part of the board that is shown, in board millimetres. */
  readonly area: Bounds;
  /** Where the top left corner of that part goes on the page. */
  readonly x: number;
  readonly y: number;
  /** Paper millimetres per board millimetre. 1 is true size. */
  readonly scale: number;
}

export interface Page {
  readonly widthMm: number;
  readonly heightMm: number;
  /** "B3", "Overview" */
  readonly label: string;
  readonly view?: View;
  /** Drawn over the view. */
  readonly marks: readonly SceneNode[];
  /** Where the finished sheet ends, for print shops: the page is cut here, and ink runs past it by the bleed. */
  readonly trim?: { readonly area: Bounds; readonly bleedMm: number };
}

/** The page as an SVG picture. `prefix` must be different for every page shown at the same time. */
export function pageToSvg(
  page: Page, scene: Scene, options: { readonly assets?: Readonly<Record<string, ImageAsset>>; readonly prefix: string },
): string {
  const n = (v: number) => trimNumber(v, 3);
  const v = page.view;
  let inner = '';
  if (v) {
    const [w, h] = [B.width(v.area), B.height(v.area)];
    inner = `<svg x="${n(v.x)}" y="${n(v.y)}" width="${n(w * v.scale)}" height="${n(h * v.scale)}" viewBox="${n(v.area.minX)} ${n(v.area.minY)} ${n(w)} ${n(h)}" preserveAspectRatio="none">`
      + `<rect width="${n(scene.widthMm)}" height="${n(scene.heightMm)}" fill="${scene.background}"/>${svgBody(scene.nodes, options)}</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(page.widthMm)} ${n(page.heightMm)}">`
    + `<rect width="100%" height="100%" fill="#ffffff"/>${inner}${svgBody(page.marks, { ...options, prefix: `${options.prefix}m` })}</svg>`;
}
