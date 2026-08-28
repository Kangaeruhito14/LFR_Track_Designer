/**
 * ToolIcon — the editor's tool palette, drawn.
 *
 * The toolbar mixed emoji with typographic characters: a raised hand and a
 * pencil and a ruler and a broom next to an arrow glyph, a slash, an arc glyph
 * and a rectangle glyph. They came from different fonts at different weights on
 * different baselines, so the palette read as a row of found objects rather
 * than one instrument — and the emoji ignored the active and disabled colours
 * entirely, staying full-colour when a tool was greyed out.
 *
 * These are drawn on the same 24-unit grid as the marketing icon set, in
 * `currentColor`, so a tool that is active turns green and a tool that is
 * disabled fades with the rest of the button.
 *
 * Each one shows what the tool produces rather than a picture of an implement:
 * the pen is a Bézier segment with its endpoints, the arc is an arc with its
 * chord, the measure tool is a dimension line with end ticks.
 */
import React from 'react';

const PATHS: Record<string, React.ReactNode> = {
  select: <path d="M5 3l14 8.5-6 1.4-2.2 5.9z" />,
  hand: (
    <>
      <path d="M9 11V5.4a1.4 1.4 0 0 1 2.8 0V11" />
      <path d="M11.8 10.4V4.6a1.4 1.4 0 0 1 2.8 0V11" />
      <path d="M14.6 11V6.4a1.4 1.4 0 0 1 2.8 0V14a6 6 0 0 1-6 6h-.6a5 5 0 0 1-3.7-1.7L4 14.6a1.5 1.5 0 0 1 2.2-2L9 15.4" />
    </>
  ),
  pen: (
    <>
      <path d="M3 18C6.5 18 8 6 12 6s5.5 12 9 12" />
      <circle cx="3" cy="18" r="1.9" />
      <circle cx="21" cy="18" r="1.9" />
      <path d="M12 6.2 7 9M12 6.2 17 9" />
    </>
  ),
  line: (
    <>
      <path d="M5 19 19 5" />
      <circle cx="5" cy="19" r="1.9" />
      <circle cx="19" cy="5" r="1.9" />
    </>
  ),
  arc: (
    <>
      {/* A semicircle: radius equals half the chord, so the arc rises 8 units
          instead of the 3.5 an 11-unit radius gave, which read as a flat line. */}
      <path d="M4 17A8 8 0 0 1 20 17" />
      <circle cx="4" cy="17" r="1.9" />
      <circle cx="20" cy="17" r="1.9" />
    </>
  ),
  rect: <rect x="4" y="6" width="16" height="12" rx="1.5" />,
  circle: <circle cx="12" cy="12" r="8" />,
  text: <path d="M5 6V4.5h14V6M12 4.5V19M9 19h6" />,
  measure: (
    <>
      <path d="M3 12h18M3 8.5v7M21 8.5v7" />
      <path d="M9 10.5v3M15 10.5v3" />
    </>
  ),
  eraser: (
    <>
      <path d="M9 20h11" />
      <path d="m13.6 4.9 5.5 5.5a1.5 1.5 0 0 1 0 2.1l-5.6 5.6a1.5 1.5 0 0 1-2.1 0l-5.5-5.5a1.5 1.5 0 0 1 0-2.1l5.6-5.6a1.5 1.5 0 0 1 2.1 0z" />
      <path d="m8.6 9.9 5.5 5.5" />
    </>
  ),
};

export default function ToolIcon({ name, size = 20 }: { name: string; size?: number }) {
  const body = PATHS[name];
  if (!body) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {body}
    </svg>
  );
}
