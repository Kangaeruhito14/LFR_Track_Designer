/**
 * @trackforge/geometry — the domain intelligence.
 *
 * Pure, DOM-free, millimetre-native geometry. This is the layer LFR_Track.md
 * §180 calls the real differentiator: the software knows what a track IS —
 * a centreline with a width, a radius at every point, junctions, gaps — rather
 * than treating it as ink on a canvas.
 *
 * Nothing here imports a renderer, a framework or the database. The canvas
 * renderer, the SVG exporter, the PDF exporter and (later) the Webots exporter
 * all consume this and never each other, which is §162 satisfied by
 * construction rather than by intention.
 */
export * from './units';
export * from './path';
export * from './generators';
