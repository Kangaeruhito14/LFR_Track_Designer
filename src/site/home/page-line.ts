/**
 * Behind the home page lies a real track. This measures the places the page leaves free, builds the
 * track, draws it, and lets a robot follow it as the page is scrolled.
 */
import { factsOf } from '@/core/analysis/facts';
import type { TrackDocument } from '@/core/document/types';
import { findPath } from '@/core/document/paths';
import type { ResolvedPath } from '@/core/geometry/path';
import { ROBOT_PRESETS } from '@/core/robot/profile';
import { buildScene } from '@/core/scene/build';
import { formatDistance } from '@/core/units';
import { canShare, shareLink } from '@/storage/share';
import { drawRobot, drawTrack } from './draw';
import { type Ride, heights, isParked, ride, startRide } from './ride';
import { type Box, type FigureName, type Lane, pageTrack } from './track';

/** Millimetres for each pixel. On a phone the track is shown smaller, so that its figures fit. */
const scaleFor = (width: number): number => (width < 700 ? 2.3 : width < 1100 ? 1.9 : 1.6);
/** The part of the window above this line is where the robot has already been. */
const EYE = 0.6;
const ROBOT = ROBOT_PRESETS[2];
const AHEAD = ROBOT.sensorAheadMm * 0.8;

export function startPageLine(home: HTMLElement): void {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'home-line');
  svg.setAttribute('aria-hidden', 'true');
  home.prepend(svg);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let path: ResolvedPath | null = null;
  let sAt: (y: number) => number = () => 0;
  let robot: SVGElement | null = null;
  let now: Ride | null = null;
  let k = 1;
  let size = '';
  /** The time of the frame before. The first frame only starts the clock. */
  let last: number | null = null;
  let running = false;

  const goal = (): number => {
    if (!path) return 0;
    const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    return bottom ? path.length : sAt((innerHeight * EYE - home.getBoundingClientRect().top) * k);
  };
  const show = (): void => {
    if (robot && now) robot.setAttribute('transform', `translate(${now.point.x.toFixed(1)} ${now.point.y.toFixed(1)}) rotate(${((now.angle * 180) / Math.PI).toFixed(1)})`);
  };
  const step = (time: number): void => {
    if (!path || !now || calm.matches) {
      running = false;
      return;
    }
    now = ride(path, now, goal(), Math.min(0.05, (time - (last ?? time)) / 1000), AHEAD);
    last = time;
    show();
    running = !isParked(now, path, goal(), AHEAD);
    if (running) requestAnimationFrame(step);
  };
  const go = (): void => {
    if (running || !path || calm.matches) return;
    running = true;
    last = null;
    requestAnimationFrame(step);
  };

  const build = (): void => {
    const page = home.getBoundingClientRect();
    const key = `${Math.round(page.width)} ${Math.round(page.height)}`;
    if (key === size) return;
    k = scaleFor(page.width);
    const boxOf = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      return { x: (r.left - page.left) * k, y: (r.top - page.top) * k, w: r.width * k, h: r.height * k };
    };
    // The styles can switch a lane off with `--lane: off`, where the line passes beside it.
    const lanes = [...home.querySelectorAll<HTMLElement>('[data-figure]')]
      .filter((el) => getComputedStyle(el).getPropertyValue('--lane').trim() !== 'off')
      .map((el): Lane => ({ ...boxOf(el), figure: el.dataset.figure as FigureName }));
    const track = pageTrack({ w: page.width * k, h: page.height * k }, lanes, [...home.querySelectorAll('[data-band]')].map(boxOf));
    if (!track) return;
    const first = size === '';
    size = key;
    drawTrack(svg, track.doc, buildScene(track.doc), track.notes, k);
    robot = drawRobot(svg, ROBOT);
    path = findPath(track.doc, track.line)!.path;
    sAt = heights(path);
    // On the first visit it sets off from the start box. After a reload further down, it is already there.
    now = startRide(path, calm.matches || (first && scrollY < innerHeight / 2) ? 0 : goal(), AHEAD);
    show();
    go();
    tell(home, track.doc);
  };

  let queued = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(build);
  }).observe(home);
  addEventListener('scroll', go, { passive: true });
  calm.addEventListener('change', go);
}

/** The end of the page says how long the line was, and offers it as a track. */
function tell(home: HTMLElement, doc: TrackDocument): void {
  const end = home.querySelector<HTMLElement>('[data-end]');
  const link = home.querySelector<HTMLAnchorElement>('[data-open-page]');
  if (!end || !link || !canShare()) return;
  const { routeMm, bends } = factsOf(doc);
  if (routeMm === null) return;
  end.querySelector('[data-length]')!.textContent = formatDistance(routeMm);
  end.querySelector('[data-bends]')!.textContent = String(bends);
  void shareLink(doc, new URL('/studio/', location.href).href).then(({ url }) => {
    link.href = url;
    end.hidden = false;
    link.hidden = false;
  });
}
