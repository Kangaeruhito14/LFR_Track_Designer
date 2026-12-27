/** The studio's own icons, drawn on a 20 by 20 grid with one line weight. */
import { memo } from 'react';

/** Stroked outlines. A second entry is filled instead of stroked. */
const ICONS = {
  select: ['M5 3.5l10.5 6-4.7 1.2-2.5 4.2z'],
  points: ['M5.5 14.5C6 8 10 5.8 14.5 5.5', 'M3.5 12.5h4v4h-4zM12.5 3.5h4v4h-4z'],
  pen: ['M3.5 16.5l1-4 8.3-8.3a1.8 1.8 0 0 1 2.5 0l.5.5a1.8 1.8 0 0 1 0 2.5L7.5 15.5zM11.5 5.5l3 3'],
  connect: ['M2.5 14.5h3.2a4 4 0 0 0 4-4v-1a4 4 0 0 1 4-4h3.8', 'M1.5 12.9h2.6v3.2H1.5zM15.9 3.9h2.6v3.2h-2.6z'],
  area: ['M3.5 4.5h13v11h-13zM3.5 10l5.5-5.5M3.5 15.5l11-11M9 15.5l7.5-7.5'],
  text: ['M4.5 6V4.5h11V6M10 4.5v11M7.5 15.5h5'],
  measure: ['M2.8 13.2L13.2 2.8l4 4L6.8 17.2zM5.6 10.4l1.8 1.8M8.4 7.6l1.2 1.2M11.2 4.8L13 6.6'],
  hand: ['M6 10.5V5.8a1.2 1.2 0 0 1 2.4 0V9 4.4a1.2 1.2 0 0 1 2.4 0V9 5.2a1.2 1.2 0 0 1 2.4 0v4.6V7.4a1.2 1.2 0 0 1 2.3 0v4.4c0 3-2 5-4.8 5-2.2 0-3.5-.9-4.6-2.7L3.8 11a1.2 1.2 0 0 1 2-1.3z'],
  plus: ['M10 4v12M4 10h12'],
  minus: ['M4 10h12'],
  undo: ['M7.5 4L4 7.5 7.5 11M4.5 7.5h7a4.5 4.5 0 0 1 0 9H8'],
  redo: ['M12.5 4L16 7.5 12.5 11M15.5 7.5h-7a4.5 4.5 0 0 0 0 9H12'],
  close: ['M5 5l10 10M15 5L5 15'],
  check: ['M4 10.5l4 4 8-9'],
  warning: ['M10 3.5l7.5 13h-15zM10 8v4M10 14.2v.3'],
  error: ['M6.8 2.8h6.4l4 4v6.4l-4 4H6.8l-4-4V6.8zM10 6.5v4.3M10 13.3v.3'],
  info: ['M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 9.2v4.3M10 6.5v.3'],
  person: ['M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 16.5c.5-3 2.8-4.5 6-4.5s5.5 1.5 6 4.5'],
  up: ['M5.5 12.5L10 8l4.5 4.5'],
  down: ['M5.5 8l4.5 4.5L14.5 8'],
  right: ['M8 5.5l4.5 4.5L8 14.5'],
  left: ['M12 5.5L7.5 10l4.5 4.5'],
  straight: ['M10 16.5V4M5.5 8.5L10 4l4.5 4.5'],
  turnLeft: ['M15 16.5V11a3 3 0 0 0-3-3H4.5M8 4L4 8l4 4'],
  turnRight: ['M5 16.5V11a3 3 0 0 1 3-3h7.5M12 4l4 4-4 4'],
  search: ['M9 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM13.5 13.5L17 17'],
  eye: ['M2.5 10S5 5 10 5s7.5 5 7.5 5-2.5 5-7.5 5-7.5-5-7.5-5zM10 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z'],
  eyeOff: ['M4 4l12 12M8 5.3A8 8 0 0 1 10 5c5 0 7.5 5 7.5 5a13 13 0 0 1-2 2.7M12.3 14.6a7 7 0 0 1-2.3.4c-5 0-7.5-5-7.5-5a13 13 0 0 1 2.6-3.2'],
  lock: ['M5 9h10v7.5H5zM7 9V6.5a3 3 0 0 1 6 0V9'],
  unlock: ['M5 9h10v7.5H5zM7 9V6a3 3 0 0 1 5.8-1'],
  trash: ['M4 5.5h12M8 5.5v-2h4v2M5.5 5.5l.7 11h7.6l.7-11M8.5 8.5v5M11.5 8.5v5'],
  copy: ['M7 7h9.5v9.5H7zM13 7V3.5H3.5V13H7'],
  layers: ['M10 3.5l7 3.7-7 3.7-7-3.7zM3.5 10.5l6.5 3.5 6.5-3.5M3.5 13.5l6.5 3.5 6.5-3.5'],
  library: ['M3.5 3.5h5v5h-5zM11.5 3.5h5v5h-5zM3.5 11.5h5v5h-5zM11.5 11.5h5v5h-5z'],
  grid: ['M3.5 3.5h13v13h-13zM3.5 7.8h13M3.5 12.2h13M7.8 3.5v13M12.2 3.5v13'],
  magnet: ['M4.5 4h3v6a2.5 2.5 0 0 0 5 0V4h3v6a5.5 5.5 0 0 1-11 0zM4.5 7h3M12.5 7h3'],
  ruler: ['M2.5 7h15v6h-15zM5.5 7v2.5M8.5 7v3.5M11.5 7v2.5M14.5 7v3.5'],
  play: ['M6.5 4l9 6-9 6z'],
  pause: ['M7 4.5v11M13 4.5v11'],
  restart: ['M5 5.5v4h4M5.3 9.3A5.5 5.5 0 1 1 5 12.5'],
  share: ['M10 12.5V3M6.5 6.2L10 2.8l3.5 3.4M5 9.5H3.8v7.3h12.4V9.5H15'],
  link: ['M8.5 11.5a3 3 0 0 0 4.2 0l3-3a3 3 0 0 0-4.2-4.2l-1 1M11.5 8.5a3 3 0 0 0-4.2 0l-3 3a3 3 0 0 0 4.2 4.2l1-1'],
  download: ['M10 3v9.5M6.5 9.3l3.5 3.4 3.5-3.4M3.8 13.5v3.3h12.4v-3.3'],
  open: ['M10 13V3.5M6.5 6.8L10 3.3l3.5 3.5M3.8 13.5v3.3h12.4v-3.3'],
  print: ['M6 7V3.5h8V7M6 14H3.5V7h13v7H14M6 11.5h8v5H6z'],
  sun: ['M10 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM10 2.5V4M10 16v1.5M2.5 10H4M16 10h1.5M4.7 4.7l1 1M14.3 14.3l1 1M4.7 15.3l1-1M14.3 5.7l1-1'],
  moon: ['M16 11.5A6.5 6.5 0 0 1 8.5 4a6.5 6.5 0 1 0 7.5 7.5z'],
  system: ['M3 4h14v9.5H3zM7.5 16.5h5M10 13.5v3'],
  more: ['M5 10h.1M10 10h.1M15 10h.1'],
  menu: ['M3.5 5.5h13M3.5 10h13M3.5 14.5h13'],
  group: ['M3.5 3.5h13v13h-13zM6.5 6.5h4v4h-4zM10 10h4v4h-4z'],
  flipX: ['M10 3v14M7.5 5.5v9h-5zM12.5 5.5v9h5z'],
  flipY: ['M3 10h14M5.5 7.5h9v-5zM5.5 12.5h9v5z'],
  rotate: ['M15 5.5v4h-4M14.7 9.3A5.5 5.5 0 1 0 15 12.5'],
  external: ['M8 4.5H4v11.5h11.5V12M11 4h5v5M16 4l-7.5 7.5'],
  board: ['M3 4.5h14v11H3zM3 7h2M3 10h3M3 13h2M7 4.5v2M10 4.5v3M13 4.5v2'],
  image: ['M3 4h14v12H3zM3.5 14l4-4.5 3 3 2.5-2.5 3.5 4M13 7.5h.1'],
  route: ['M4.5 16.5v-7a3 3 0 0 1 3-3h7.5M12 3.5l3 3-3 3M2.8 16.5h3.4'],
  gear: ['M4 6h7M15 6h1M13 6m-1.8 0a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0M4 14h1M9 14h7M7 14m-1.8 0a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0'],
  file: ['M5 3h6.5L15 6.5V17H5zM11.5 3v3.5H15'],
  clock: ['M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 6v4l2.8 1.8'],
  fix: ['M12.8 3.2a4 4 0 0 0-4.9 5.2l-5 5a1.6 1.6 0 0 0 2.3 2.3l5-5a4 4 0 0 0 5.2-4.9l-2.3 2.3-2.3-.4-.4-2.3z'],
  target: ['M10 15.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM10 2.5v4M10 13.5v4M2.5 10h4M13.5 10h4'],
  book: ['M10 5.5C8.5 4.2 6 3.8 3.5 4v11.5c2.5-.2 5 .2 6.5 1.5 1.5-1.3 4-1.7 6.5-1.5V4C14 3.8 11.5 4.2 10 5.5zM10 5.5V17'],
  robot: ['M5 6.5h10v9H5zM3 9v4M17 9v4M8 3.5v3M12 3.5v3M8.2 10.5h.1M11.8 10.5h.1M8 13h4'],
  alignLeft: ['M3.5 3v14M6 5.5h10v3H6zM6 11.5h6v3H6z'],
  alignCentre: ['M10 3v14M5 5.5h10v3H5zM7 11.5h6v3H7z'],
  alignRight: ['M16.5 3v14M4 5.5h10v3H4zM8 11.5h6v3H8z'],
  alignTop: ['M3 3.5h14M5.5 6v10h3V6zM11.5 6v6h3V6z'],
  alignMiddle: ['M3 10h14M5.5 5v10h3V5zM11.5 7v6h3V7z'],
  alignBottom: ['M3 16.5h14M5.5 4v10h3V4zM11.5 8v6h3V8z'],
  spreadX: ['M3.5 3v14M16.5 3v14M8 6h4v8H8z'],
  spreadY: ['M3 3.5h14M3 16.5h14M6 8h8v4H6z'],
  corner: ['M4.5 16V4.5H16'],
  rounded: ['M4.5 16v-4.5a7 7 0 0 1 7-7H16'],
  smooth: ['M3 14c3 0 3.5-8 7-8s4 8 7 8'],
  line: ['M4 15L16 5'],
  arc: ['M3.5 14a8 8 0 0 1 13 0'],
  curve: ['M3.5 15C7 15 6 5 10 5s3 10 6.5 10'],
  sidebar: ['M3 4h14v12H3zM8 4v12'],
  reverse: ['M4 7h11M12 4l3 3-3 3M16 13H5M8 10l-3 3 3 3'],
  scissors: ['M6 8.2a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15.8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7.7 7.2L16.5 14M7.7 12.8L16.5 6'],
  loop: ['M6 6h8a4 4 0 0 1 0 8H6a4 4 0 0 1 0-8z'],
  keyboard: ['M2.5 5.5h15v9h-15zM5.5 8.5h.1M8.5 8.5h.1M11.5 8.5h.1M14.5 8.5h.1M6.5 11.5h7'],
  home: ['M3.5 9.5L10 4l6.5 5.5M5.5 8.5v8h9v-8'],
} as const;

export type IconName = keyof typeof ICONS;

/** Icons made of small filled squares or dots, on top of their outline. */
const FILLED: ReadonlySet<IconName> = new Set(['points', 'connect']);
const HEAVY: ReadonlySet<IconName> = new Set(['more']);

export const Icon = memo(function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const [outline, solid] = ICONS[name] as readonly [string, string?];
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d={outline} fill="none" stroke="currentColor" strokeWidth={HEAVY.has(name) ? 2.6 : 1.5} strokeLinecap="round" strokeLinejoin="round" />
      {solid && <path d={solid} fill={FILLED.has(name) ? 'currentColor' : 'none'} />}
    </svg>
  );
});
