/** The board. Turns the pointer, the wheel and fingers into tool actions and moves of the view. */
import { type PointerEvent as ReactPointerEvent, memo, useEffect, useMemo, useRef } from 'react';
import { luminance } from '@/core/color';
import type { TrackDocument } from '@/core/document/types';
import { buildScene } from '@/core/scene/build';
import { dist } from '@/core/geometry/vec';
import { isMac } from '../commands/keys';
import { takeFile } from '../commands/files';
import { dragging, held } from '../commands/shortcuts';
import { get, pan, select, set, showDraft, shownDoc, useStudio, zoomBy, zoomToFit } from '../state/store';
import { TOOLS } from '../tools';
import { setCursor } from '../tools/select';
import { hitsAt } from '@/core/editing/hit';
import { type At, type Drag, overlay } from '../tools/tool';
import { Overlay, Readout } from './Overlay';
import { atOf } from './pointer';
import { Rulers } from './Rulers';
import { SceneView } from './SceneView';
import { type Size, type View, fit, gridStep, toWorld } from './view';

// ── Drawing ───────────────────────────────────────────────────────────────

/** Only the lines that can be seen, in millimetres. */
function gridPath(doc: TrackDocument, view: View, size: Size, step: number): string {
  const { widthMm, heightMm } = doc.board;
  const a = toWorld(view, { x: 0, y: 0 });
  const b = toWorld(view, { x: size.w, y: size.h });
  const [x0, x1] = [Math.max(0, a.x), Math.min(widthMm, b.x)];
  const [y0, y1] = [Math.max(0, a.y), Math.min(heightMm, b.y)];
  let d = '';
  for (let i = Math.max(1, Math.ceil(x0 / step)); i * step <= x1; i++) d += `M${i * step} ${y0}V${y1}`;
  for (let i = Math.max(1, Math.ceil(y0 / step)); i * step <= y1; i++) d += `M${x0} ${i * step}H${x1}`;
  return d;
}

const Grid = memo(function Grid({ doc, view, size }: { doc: TrackDocument; view: View; size: Size }) {
  const gridMm = useStudio((s) => s.settings.gridMm);
  const step = gridStep(gridMm, view.scale);
  const tone = luminance(doc.board.color) > 0.35 ? 'grid-dark' : 'grid-light';
  return (
    <g className={tone}>
      <path d={gridPath(doc, view, size, step)} />
      <path className="grid-major" d={gridPath(doc, view, size, step * 10)} />
    </g>
  );
});

const Board = memo(function Board() {
  const doc = useStudio(shownDoc);
  const view = useStudio((s) => s.view);
  const size = useStudio((s) => s.size);
  const showGrid = useStudio((s) => s.settings.showGrid);
  const scene = useMemo(() => buildScene(doc), [doc]);
  return (
    <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
      <rect className="board-edge" width={scene.widthMm} height={scene.heightMm} />
      <rect width={scene.widthMm} height={scene.heightMm} fill={scene.background} />
      {showGrid && <Grid doc={doc} view={view} size={size} />}
      <SceneView scene={scene} assets={doc.assets} />
    </g>
  );
});

// ── Input ─────────────────────────────────────────────────────────────────

const DOUBLE_MS = 400;
const HOLD_MS = 500;
/** A finger that rests is never quite still. */
const HOLD_PX = 8;

interface Finger { x: number; y: number }

/** All state of one pointer interaction. It never needs a redraw, so it lives outside React. */
class Input {
  private drag: Drag | null = null;
  private pointer = -1;
  private last: At | null = null;
  private lastPress = { time: 0, x: 0, y: 0, count: 0 };
  private readonly fingers = new Map<number, Finger>();
  private pinch: { distance: number; x: number; y: number } | null = null;
  private holding: ReturnType<typeof setTimeout> | undefined;

  private get tool() { return TOOLS[get().tool].tool; }

  private count(at: At): number {
    const now = performance.now();
    const { lastPress: l } = this;
    const again = now - l.time < DOUBLE_MS && Math.hypot(at.screen.x - l.x, at.screen.y - l.y) < (at.touch ? 24 : 6);
    this.lastPress = { time: now, x: at.screen.x, y: at.screen.y, count: again ? l.count + 1 : 1 };
    return this.lastPress.count;
  }

  private begin(drag: Drag | void, id: number): void {
    if (!drag) return;
    this.drag = drag;
    this.pointer = id;
    dragging.cancel = () => this.cancel();
  }

  /** Opens the menu for whatever is at this place. */
  menu(at: At): void {
    const s = get();
    if (s.phase !== 'ready' || (s.tool !== 'select' && s.tool !== 'points')) return;
    // After a long touch, a drag may just have begun.
    this.cancel();
    const hit = hitsAt(s.history.present, at.p, at.near)[0];
    if (hit && !s.selection.has(hit.id)) select([hit.id]);
    else if (!hit && s.tool === 'select') select([]);
    set({ menu: at.screen });
  }

  /** iPhones do not report a long touch, so it is timed here. */
  private hold(at: At): void {
    this.holding = setTimeout(() => {
      this.menu(at);
      // The finger leaves the glass over the menu. That must not count as a choice.
      const swallow = (e: MouseEvent) => e.stopPropagation();
      addEventListener('click', swallow, { capture: true, once: true });
      addEventListener('pointerdown', () => removeEventListener('click', swallow, { capture: true }), { capture: true, once: true });
    }, HOLD_MS);
  }

  cancel(): void {
    clearTimeout(this.holding);
    const { drag } = this;
    this.drag = null;
    dragging.cancel = null;
    if (!drag) return;
    drag.cancel?.();
    showDraft(null);
    overlay();
  }

  down(event: ReactPointerEvent<HTMLElement>): void {
    if (get().phase !== 'ready') return;
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    if (get().menu) set({ menu: null });
    const at = atOf(event);
    if (at.touch) {
      this.fingers.set(event.pointerId, at.screen);
      if (this.fingers.size === 2) {
        this.cancel();
        this.pinch = this.spread();
        return;
      }
      if (this.fingers.size > 2) return;
    }
    if (this.drag) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    this.last = at;
    if (event.button === 1 || (event.button === 0 && held.space)) {
      event.preventDefault();
      this.begin(TOOLS.hand.tool.press?.(at, 1), event.pointerId);
      return;
    }
    if (event.button !== 0) return;
    this.begin(this.tool.press?.(at, this.count(at)), event.pointerId);
    if (at.touch) this.hold(at);
  }

  move(event: ReactPointerEvent<HTMLElement>): void {
    const at = atOf(event);
    if (at.touch && this.fingers.has(event.pointerId)) this.fingers.set(event.pointerId, at.screen);
    if (this.pinch) {
      const now = this.spread();
      pan(now.x - this.pinch.x, now.y - this.pinch.y);
      if (this.pinch.distance > 10) zoomBy(now.distance / this.pinch.distance, now);
      this.pinch = now;
      return;
    }
    this.last = at;
    if (dist(at.screen, this.lastPress) > HOLD_PX) clearTimeout(this.holding);
    if (!at.touch) set({ pointer: at.p });
    if (this.drag) {
      if (event.pointerId === this.pointer) this.drag.move(at);
    } else if (get().phase === 'ready' && !held.space) this.tool.hover?.(at);
  }

  up(event: ReactPointerEvent<HTMLElement>): void {
    this.fingers.delete(event.pointerId);
    clearTimeout(this.holding);
    if (this.pinch) {
      if (this.fingers.size === 0) this.pinch = null;
      return;
    }
    if (!this.drag || event.pointerId !== this.pointer) return;
    const { drag } = this;
    this.drag = null;
    dragging.cancel = null;
    if (event.type === 'pointerup') drag.end(atOf(event));
    else {
      drag.cancel?.();
      showDraft(null);
      overlay();
    }
  }

  leave(): void {
    if (this.drag) return;
    set({ pointer: null });
    this.last = null;
    this.tool.leave?.();
  }

  /** Shift, Alt and Ctrl take effect at once, without waiting for the pointer to move. */
  modifiers(event: KeyboardEvent): void {
    if (!['Shift', 'Alt', 'Control', 'Meta'].includes(event.key) || !this.last || event.repeat) return;
    const at: At = { ...this.last, shift: event.shiftKey, alt: event.altKey, mod: isMac() ? event.metaKey : event.ctrlKey };
    this.last = at;
    if (this.drag) this.drag.move(at);
    else if (get().tool === 'pen' || get().tool === 'place') this.tool.hover?.(at);
    if (event.key === 'Alt') event.preventDefault();
  }

  private spread(): { distance: number; x: number; y: number } {
    const [a, b] = [...this.fingers.values()];
    return b ? { distance: dist(a, b), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { distance: 0, x: a?.x ?? 0, y: a?.y ?? 0 };
  }
}

function onWheel(event: WheelEvent): void {
  event.preventDefault();
  if (get().phase !== 'ready') return;
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
  if (event.ctrlKey || event.metaKey) {
    // A pinch on a touch pad arrives as many small steps, a mouse wheel as few large ones.
    const step = Math.max(-60, Math.min(60, event.deltaY * unit));
    zoomBy(Math.exp(-step * 0.006), atOf(event).screen);
    return;
  }
  const [x, y] = event.shiftKey && event.deltaX === 0 ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
  pan(-x * unit, -y * unit);
}

/** Keeps the whole board in view while the panels open and close, unless the person has moved the view. */
function onResize(next: Size): void {
  const { size, view, phase, history } = get();
  if (next.w === size.w && next.h === size.h) return;
  const { widthMm, heightMm } = history.present.board;
  const whole = { minX: 0, minY: 0, maxX: widthMm, maxY: heightMm };
  const fitted = size.w === 0 || Math.abs(fit(whole, size, Math.min(56, size.w / 8, size.h / 8)).scale - view.scale) < 1e-6;
  set({ size: next });
  if (phase === 'ready' && fitted) zoomToFit();
  else set({ view: { ...view, x: view.x + (next.w - size.w) / 2, y: view.y + (next.h - size.h) / 2 } });
}

export function Canvas() {
  const ref = useRef<HTMLDivElement>(null);
  const input = useMemo(() => new Input(), []);
  const tool = useStudio((s) => s.tool);
  const size = useStudio((s) => s.size);
  const rulers = useStudio((s) => s.settings.showRulers);
  const title = useStudio((s) => s.history.present.title);

  useEffect(() => setCursor(TOOLS[tool].tool.cursor), [tool]);
  useEffect(() => {
    const el = ref.current!;
    const watch = new ResizeObserver(([entry]) => onResize({ w: Math.round(entry.contentRect.width), h: Math.round(entry.contentRect.height) }));
    watch.observe(el);
    const keys = (e: KeyboardEvent) => input.modifiers(e);
    el.addEventListener('wheel', onWheel, { passive: false });
    addEventListener('keydown', keys);
    addEventListener('keyup', keys);
    return () => {
      watch.disconnect();
      el.removeEventListener('wheel', onWheel);
      removeEventListener('keydown', keys);
      removeEventListener('keyup', keys);
    };
  }, [input]);

  return (
    <div
      ref={ref} className="canvas" role="application" aria-label={`Drawing area for ${title}`} tabIndex={-1}
      onPointerDown={(e) => input.down(e)} onPointerMove={(e) => input.move(e)} onPointerUp={(e) => input.up(e)} onPointerCancel={(e) => input.up(e)} onPointerLeave={() => input.leave()}
      onContextMenu={(e) => { e.preventDefault(); input.menu(atOf(e)); }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }}
      onDrop={(e) => {
        const file = e.dataTransfer.files[0];
        if (!file) return;
        e.preventDefault();
        void takeFile(file, true, atOf(e).p);
      }}
    >
      <svg className="canvas-svg" width={size.w} height={size.h} aria-hidden="true">
        <Board />
        <Overlay />
      </svg>
      {rulers && <Rulers />}
      <Readout />
    </div>
  );
}
