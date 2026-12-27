/** A small picture of a track for lists. Photos are left out, because they would make lists slow. */
import type { TrackDocument } from '../document/types';
import { buildScene } from '../scene/build';
import { sceneToSvg } from './svg';

const MOST_CHARACTERS = 300_000;

/** SVG text, or empty when the track is too detailed for a thumbnail. */
export function thumbnail(doc: TrackDocument): string {
  const svg = sceneToSvg(buildScene(doc));
  return svg.length <= MOST_CHARACTERS ? svg : '';
}
