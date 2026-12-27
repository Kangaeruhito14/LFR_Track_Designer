/** Gives a photo its true size: drag along something whose length is known, then type that length. */
import { create } from 'zustand';
import { changeElement, elementById, transformElement } from '@/core/document/edit';
import { scaleAbout } from '@/core/geometry/transform';
import { type Vec, dist } from '@/core/geometry/vec';
import { currentDoc, edit, set } from '../state/store';
import { type Tool, overlay } from './tool';

interface Calibration {
  readonly imageId: string | null;
  readonly a: Vec | null;
  readonly b: Vec | null;
}
const NONE: Calibration = { imageId: null, a: null, b: null };

export const useCalibration = create<Calibration>(() => NONE);

export function startCalibration(imageId: string): void {
  useCalibration.setState({ imageId, a: null, b: null });
  set({ tool: 'calibrate' });
}

/** Scales the photo so that the drawn distance has this length. The first point stays where it is. */
export function applyCalibration(lengthMm: number): void {
  const { imageId, a, b } = useCalibration.getState();
  if (!imageId || !a || !b || !elementById(currentDoc(), imageId)) return;
  const k = lengthMm / dist(a, b);
  edit('Set scale', (doc) => changeElement(doc, imageId, (e) => transformElement(e, scaleAbout(a, k))), { select: [imageId] });
  set({ tool: 'select' });
  useCalibration.setState(NONE);
  overlay();
}

export const calibrateTool: Tool = {
  cursor: 'crosshair',
  press(at) {
    const a = at.p;
    return {
      // The measured line stays visible while its length is typed.
      end(now) {
        if (dist(a, now.p) < 1) return;
        useCalibration.setState({ a, b: now.p });
        overlay({ rays: [{ a, b: now.p }] });
        requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[data-field="true-length"]')?.focus());
      },
      move(now) {
        useCalibration.setState({ a, b: now.p });
        overlay({ rays: [{ a, b: now.p }] });
      },
    };
  },
  stop() {
    useCalibration.setState(NONE);
    overlay();
  },
};
