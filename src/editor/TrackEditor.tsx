/**
 * TrackEditor — Core React canvas editor using Fabric.js + Zustand
 *
 * Features:
 * - Full Fabric.js canvas with drawing, selection, and manipulation
 * - 10-tool toolbar with keyboard shortcuts (Measure is honestly disabled — see MEASURE_DISABLED)
 * - Track components dock, properties panel, layers panel
 * - Validation panel driven by ./validator
 * - Undo/redo with Ctrl+Z/Ctrl+Y, command palette (Ctrl+K), context menu, shortcuts help (?)
 * - Grid, snapping, zoom, pan
 * - Autosave to Supabase with a localStorage draft fallback when signed out
 * - PNG/WebP/SVG/PDF/.tfg export
 */
import React, { useEffect, useRef, useCallback, useState } from 'react';
import { useEditorStore, type Tool } from './store';
import { enableNodeEditMode, disableNodeEditMode } from './bezier';
import TrackComponentsPanel from './TrackComponentsPanel';
import ValidationPanel from './ValidationPanel';
import CommandPalette from './CommandPalette';
import ContextMenu, { getEditorContextMenuItems } from './ContextMenu';
import ToolIcon from './ToolIcon';
import KeyboardShortcutsHelp from './KeyboardShortcutsHelp';
import { validateTrack, type ValidationResult } from './validator';
import { createStartFinish, createCheckpoint, createJunction, createGap } from './components';
import * as ops from './operations';
import { buildTrackPDF, DEFAULT_PRINT_OPTIONS, type PrintOptions } from './export-pdf';
import { extractTrackModel, type TrackModel } from './track-model';
import PrintDialog from './PrintDialog';

// ── Constants ─────────────────────────────────────
/** Measure needs real-world units, which do not exist yet — the button stays visibly disabled. */
const MEASURE_DISABLED = 'Measure — needs the real-world unit system (coming in Phase 3)';

const TOOLS: { id: Tool; label: string; shortcut: string; disabled?: string }[] = [
  { id: 'select', label: 'Select', shortcut: 'V' },
  { id: 'hand', label: 'Hand', shortcut: 'H' },
  { id: 'pen', label: 'Pen', shortcut: 'P' },
  { id: 'line', label: 'Line', shortcut: 'L' },
  { id: 'arc', label: 'Arc', shortcut: 'A' },
  { id: 'rect', label: 'Rectangle', shortcut: 'R' },
  { id: 'circle', label: 'Circle', shortcut: 'C' },
  { id: 'text', label: 'Text', shortcut: 'T' },
  { id: 'measure', label: 'Measure', shortcut: 'M', disabled: MEASURE_DISABLED },
  { id: 'eraser', label: 'Eraser', shortcut: 'E' },
];

const ZOOM_LEVELS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];

const SAVE_STATUS = {
  saved: { color: 'text-green-400', dot: 'bg-green-400', label: 'Saved' },
  saving: { color: 'text-yellow-400', dot: 'bg-yellow-400', label: 'Saving...' },
  unsaved: { color: 'text-orange-400', dot: 'bg-orange-400', label: 'Unsaved' },
  offline: { color: 'text-red-400', dot: 'bg-red-400', label: 'Offline' },
  'signed-out': { color: 'text-cyan-500 dark:text-cyan-400', dot: 'bg-cyan-400', label: 'Not signed in' },
};

/** Local draft key — keeps work alive across a refresh when there is no cloud save. */
const DRAFT_KEY = 'trackforge-editor-draft';

/** Fabric 6 drops unknown props on serialise unless they are listed explicitly. */
const CUSTOM_PROPS = ['name', 'data'];

const SHAPE_TOOLS: Tool[] = ['rect', 'circle', 'line', 'text'];

/** Half-size of a shape placed by a click rather than a drag, in millimetres. */
const DEFAULT_SHAPE = 80;

// ── Module helpers ────────────────────────────────
/** One Supabase client for the whole editor session, created lazily on first use. */
let supabasePromise: Promise<any> | null = null;
function getSupabase(): Promise<any> {
  if (!supabasePromise) {
    supabasePromise = (async () => {
      const url = (import.meta as any).env?.PUBLIC_SUPABASE_URL || '';
      const key = (import.meta as any).env?.PUBLIC_SUPABASE_ANON_KEY || '';
      if (!url || !key) return null;
      try {
        const { createClient } = await import('@supabase/supabase-js');
        return createClient(url, key);
      } catch {
        return null;
      }
    })();
  }
  return supabasePromise;
}

const isDark = () => document.documentElement.classList.contains('dark');

/** Browsers cap a canvas at 16384 px per side and roughly 268 Mpx of area. */
const MAX_CANVAS_SIDE = 16384;
const MAX_CANVAS_AREA = 268_000_000;

/**
 * Write a raster export as a Blob, not a data URL.
 *
 * "Export as PNG (High Res)" is a 4x multiplier, which on a 1284x924 canvas is
 * 5136x3696 — about 19 megapixels. As a base64 data: URL that is tens of
 * megabytes, and Chrome silently refuses to download an anchor href that large,
 * so the menu item did nothing at all. An object URL has no such limit.
 *
 * The multiplier is also clamped to what the browser can actually rasterise;
 * past the limit `toDataURL` returns a blank or truncated image rather than
 * failing loudly, which would be a silent corrupt export.
 */
async function exportRaster(
  canvas: any,
  format: 'png' | 'webp',
  multiplier: number,
  name: string,
  quality: number,
  notify: (m: string) => void,
) {
  if (!canvas) return;
  const w = canvas.width || 800;
  const h = canvas.height || 600;
  const capSide = Math.min(MAX_CANVAS_SIDE / w, MAX_CANVAS_SIDE / h);
  const capArea = Math.sqrt(MAX_CANVAS_AREA / (w * h));
  const safe = Math.max(1, Math.min(multiplier, capSide, capArea));
  if (safe < multiplier) {
    notify(`Reduced to ${safe.toFixed(1)}x — ${multiplier}x exceeds what the browser can render.`);
  }

  const dataURL: string = canvas.toDataURL({ format, quality, multiplier: safe });
  const blob = await (await fetch(dataURL)).blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.download = `${name || 'track'}.${format}`;
  a.href = url;
  a.click();
  // Give the download a tick to start before the URL is invalidated.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Line colour that reads against the current canvas background. */
const inkColor = () => (isDark() ? '#ffffff' : '#000000');
const serialize = (canvas: any) => canvas.toObject(CUSTOM_PROPS);

/**
 * The track component factories default to black ink, which is invisible on the dark
 * canvas. Anything added while the dark theme is active gets the dark-theme ink instead.
 */
function retintForTheme(obj: any) {
  if (!obj || !isDark()) return;
  if (obj.stroke === '#000000') obj.set('stroke', '#ffffff');
  if (obj.fill === '#000000') obj.set('fill', '#ffffff');
  const children = typeof obj.getObjects === 'function' ? obj.getObjects() : null;
  if (Array.isArray(children) && children.length) {
    children.forEach(retintForTheme);
    obj.set('dirty', true);
  }
}

// ── Component ─────────────────────────────────────
export default function TrackEditor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const fabricRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLoadingRef = useRef(false);
  const editingPathRef = useRef<any>(null);
  const arcRef = useRef<{ start: any; preview: any } | null>(null);
  const erasingRef = useRef(false);
  const panRef = useRef<{ x: number; y: number } | null>(null);

  const {
    project, ui, history,
    setProject, setProjectName, setTool, setZoom,
    setGridVisible, setSnapEnabled, setSaveStatus, setSelectedCount,
    togglePropertiesPanel, toggleLayersPanel, toggleCommandPalette, setCommandPaletteOpen,
    pushHistory, undo, redo,
  } = useEditorStore();

  // Selected object properties
  const [selectedProps, setSelectedProps] = useState<any>(null);
  const [layers, setLayers] = useState<any[]>([]);

  // Mounted panels
  const [componentsOpen, setComponentsOpen] = useState(false);
  const [printOptions, setPrintOptions] = useState<PrintOptions>(DEFAULT_PRINT_OPTIONS);
  const [printDialogOpen, setPrintDialogOpen] = useState(false);
  const [printModel, setPrintModel] = useState<TrackModel | null>(null);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [validationOpen, setValidationOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState({ visible: false, x: 0, y: 0, onObject: false });
  const [notice, setNotice] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);

  // ── Initialize Fabric Canvas ──────────────────
  useEffect(() => {
    if (!canvasRef.current || fabricRef.current) return;
    let cancelled = false;
    let teardown: (() => void) | null = null;

    const initCanvas = async () => {
      const fabric = await import('fabric');
      if (cancelled || !canvasRef.current) return;

      // operations.ts reads Group / ActiveSelection off the global — Fabric 6 is ESM-only
      // and never installs it itself, so publish it once here.
      (window as any).fabric = fabric;

      const wrapper = wrapperRef.current;
      const width = wrapper ? wrapper.clientWidth : window.innerWidth - 320;
      const height = wrapper ? wrapper.clientHeight : window.innerHeight - 80;

      const canvas = new fabric.Canvas(canvasRef.current!, {
        backgroundColor: isDark() ? '#101828' : '#ffffff',
        width,
        height,
        selection: true,
        preserveObjectStacking: true,
        stopContextMenu: true,
        fireRightClick: true,
      });

      fabricRef.current = canvas;

      // Fabric 6 declares `freeDrawingBrush` but never assigns it — construct it explicitly
      // or drawing mode is a no-op.
      canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
      configureBrush(canvas);

      // Events
      canvas.on('selection:created', handleSelection);
      canvas.on('selection:updated', handleSelection);
      canvas.on('selection:cleared', () => {
        setSelectedCount(0);
        setSelectedProps(null);
      });

      canvas.on('object:modified', () => markDirty());
      canvas.on('object:added', (e: any) => {
        if (e?.target?.data?.__transient) return;
        if (!isLoadingRef.current) {
          // Only the track component factories ship with hardcoded black ink.
          if (e?.target?.data?.type) retintForTheme(e.target);
          markDirty();
        }
        updateLayers();
      });
      canvas.on('object:removed', (e: any) => {
        if (e?.target?.data?.__transient) return;
        if (!isLoadingRef.current) markDirty();
        updateLayers();
      });

      // Freehand strokes are real geometry — label them before they land on the canvas so the
      // layers panel, the history snapshot and the saved document all carry the same object.
      canvas.on('before:path:created', (e: any) => {
        const path = e?.path;
        if (!path) return;
        path.set('name', 'Freehand Path');
        path.data = { ...(path.data || {}), type: 'freehand' };
      });

      // Mouse wheel zoom
      canvas.on('mouse:wheel', (opt: any) => {
        const delta = opt.e.deltaY;
        let zoom = canvas.getZoom();
        zoom *= 0.999 ** delta;
        zoom = Math.max(0.1, Math.min(8, zoom));
        canvas.zoomToPoint(new fabric.Point(opt.e.offsetX, opt.e.offsetY), zoom);
        setZoom(zoom);
        opt.e.preventDefault();
        opt.e.stopPropagation();
      });

      // Double click to edit path nodes
      canvas.on('mouse:dblclick', (opt: any) => {
        const target = opt.target;
        if (target && target.type === 'path') {
          editingPathRef.current = target;
          enableNodeEditMode(target as any, canvas);
        }
      });

      canvas.on('mouse:down', (opt: any) => {
        // Click outside to exit path edit mode
        if (editingPathRef.current) {
          const target = opt.target;
          if (!target || target.data?.isNode !== true) {
            disableNodeEditMode(editingPathRef.current, canvas);
            editingPathRef.current = null;
          }
        }

        const ev = opt.e as MouseEvent;
        if (ev && ev.button === 2) { openContextMenu(canvas, opt); return; }

        const tool = currentTool();
        if (tool === 'eraser') { erasingRef.current = true; eraseAt(canvas, opt); return; }
        if (tool === 'arc') { arcRef.current = { start: canvas.getScenePoint(opt.e), preview: null }; return; }
        if (SHAPE_TOOLS.includes(tool)) {
          shapeRef.current = { tool, start: canvas.getScenePoint(opt.e), preview: null };
          return;
        }
        if (tool === 'hand' && ev) { panRef.current = { x: ev.clientX, y: ev.clientY }; canvas.setCursor('grabbing'); return; }
      });

      canvas.on('mouse:move', (opt: any) => {
        const tool = currentTool();
        if (tool === 'eraser' && erasingRef.current) { eraseAt(canvas, opt); return; }
        if (tool === 'arc' && arcRef.current) { updateArcPreview(fabric, canvas, opt); return; }
        if (shapeRef.current) { updateShapePreview(fabric, canvas, opt); return; }
        if (tool === 'hand' && panRef.current) {
          const ev = opt.e as MouseEvent;
          canvas.relativePan(new fabric.Point(ev.clientX - panRef.current.x, ev.clientY - panRef.current.y));
          panRef.current = { x: ev.clientX, y: ev.clientY };
        }
      });

      canvas.on('mouse:up', (opt: any) => {
        erasingRef.current = false;
        if (panRef.current) { panRef.current = null; canvas.setCursor('grab'); }
        if (arcRef.current) commitArc(fabric, canvas, opt);
        if (shapeRef.current) commitShape(fabric, canvas, opt);
      });

      // Resize handler via ResizeObserver
      let resizeTimer: any;
      const resizeObserver = new ResizeObserver((entries) => {
        if (!fabricRef.current) return;
        const entry = entries[0];
        if (entry) {
          clearTimeout(resizeTimer);
          resizeTimer = setTimeout(() => {
            if (!fabricRef.current) return;
            fabricRef.current.setDimensions({
              width: entry.contentRect.width,
              height: entry.contentRect.height,
            });
            fabricRef.current.renderAll();
          }, 100);
        }
      });
      if (wrapperRef.current) {
        resizeObserver.observe(wrapperRef.current);
      }

      // Keep canvas background + brush in step with the theme toggle
      const themeObserver = new MutationObserver(() => {
        canvas.backgroundColor = isDark() ? '#101828' : '#ffffff';
        configureBrush(canvas);
        canvas.requestRenderAll();
      });
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

      // Load project from URL, or fall back to the local draft
      const pathParts = window.location.pathname.split('/');
      const slug = pathParts[pathParts.length - 1];
      if (slug && slug !== 'new') {
        await loadProject(slug, canvas);
      } else {
        const restored = await restoreLocalDraft(canvas);
        if (restored && !cancelled) setDraftRestored(true);
      }

      // Push initial history state
      pushHistory(JSON.stringify(serialize(canvas)));

      teardown = () => {
        clearTimeout(resizeTimer);
        resizeObserver.disconnect();
        themeObserver.disconnect();
        canvas.dispose();
        fabricRef.current = null;
      };
      if (cancelled) teardown();
    };

    initCanvas();

    return () => {
      cancelled = true;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (teardown) teardown();
    };
  }, []);

  /** Always read the live tool — canvas handlers are bound once and must not go stale. */
  function currentTool(): Tool {
    return useEditorStore.getState().ui.activeTool;
  }

  function configureBrush(canvas: any) {
    const brush = canvas?.freeDrawingBrush;
    if (!brush) return;
    brush.width = Math.max(1, useEditorStore.getState().project.trackWidth / 10);
    brush.color = inkColor();
  }

  function handleSelection() {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObjects();
    setSelectedCount(active.length);
    if (active.length === 1) {
      const obj = active[0];
      setSelectedProps({
        left: Math.round(obj.left || 0),
        top: Math.round(obj.top || 0),
        width: Math.round((obj.width || 0) * (obj.scaleX || 1)),
        height: Math.round((obj.height || 0) * (obj.scaleY || 1)),
        angle: Math.round(obj.angle || 0),
        fill: obj.fill || 'transparent',
        stroke: obj.stroke || '#000000',
        strokeWidth: obj.strokeWidth || 1,
        opacity: Math.round((obj.opacity || 1) * 100),
        type: obj.type,
      });
    } else {
      setSelectedProps(null);
    }
  }

  function updateLayers() {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const objects = canvas.getObjects()
      .map((obj: any, idx: number) => ({
        index: idx,
        type: obj.type || 'object',
        name: obj.name || `${obj.type} ${idx + 1}`,
        visible: obj.visible !== false,
        locked: obj.lockMovementX && obj.lockMovementY,
        transient: obj.data?.__transient === true,
      }))
      .filter((l: any) => !l.transient);
    setLayers(objects.reverse());
  }

  function markDirty() {
    setSaveStatus('unsaved');
    const canvas = fabricRef.current;
    if (canvas) {
      pushHistory(JSON.stringify(serialize(canvas)));
      persistLocalDraft();
    }
    debouncedSave();
  }

  // ── Eraser ────────────────────────────────────
  /** Removes the topmost object under the pointer. Target find is skipped while erasing,
   *  so we search the object list directly instead of using canvas.findTarget(). */
  function eraseAt(canvas: any, opt: any) {
    const target = opt.target || canvas.searchPossibleTargets(canvas.getObjects(), canvas.getViewportPoint(opt.e));
    if (!target || target.data?.__transient) return;
    canvas.remove(target);
    canvas.requestRenderAll();
  }

  // ── Arc tool ──────────────────────────────────
  /**
   * Builds the quarter-ellipse that fills the drag rectangle: it starts where the drag
   * started, ends where it ended, and bulges through the corner the drag sweeps past.
   * Holding Shift bulges through the opposite corner.
   */
  function buildArcPath(fabric: any, x0: number, y0: number, x1: number, y1: number, flip: boolean) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const rx = Math.abs(dx);
    const ry = Math.abs(dy);
    const common = {
      fill: 'transparent',
      stroke: inkColor(),
      strokeWidth: Math.max(1, useEditorStore.getState().project.trackWidth / 10),
      strokeLineCap: 'round' as const,
      objectCaching: false,
    };

    // A drag that is flat in one axis has no bulge — that is a straight segment, not an arc.
    if (rx < 2 || ry < 2) {
      const line = new fabric.Path(`M ${x0} ${y0} L ${x1} ${y1}`, { ...common, name: 'Track Straight' });
      line.data = {
        type: 'straight',
        length: Math.round(Math.hypot(dx, dy)),
        angle: Math.round((Math.atan2(dy, dx) * 180) / Math.PI),
      };
      return line;
    }

    let sweep = dx * dy > 0 ? 1 : 0;
    if (flip) sweep = sweep === 1 ? 0 : 1;
    const arc = new fabric.Path(`M ${x0} ${y0} A ${rx} ${ry} 0 0 ${sweep} ${x1} ${y1}`, { ...common, name: 'Track Arc' });
    arc.data = { type: 'arc', radius: Math.round((rx + ry) / 2), rx: Math.round(rx), ry: Math.round(ry) };
    return arc;
  }

  /** Smallest drag that counts as "I meant to size this", in scene units. */
  const DRAG_THRESHOLD = 6;

  /** Build the shape a drag from `a` to `b` describes. */
  function buildDragShape(fabric: any, tool: Tool, a: {x:number;y:number}, b: {x:number;y:number}, shift: boolean) {
    const stroke = inkColor();
    const width = Math.max(1, useEditorStore.getState().project.trackWidth / 10);
    let left = Math.min(a.x, b.x);
    let top = Math.min(a.y, b.y);
    let w = Math.abs(b.x - a.x);
    let h = Math.abs(b.y - a.y);
    // Shift constrains to a square / circle, the way every editor does it.
    if (shift && tool !== 'line') {
      const side = Math.max(w, h);
      if (b.x < a.x) left = a.x - side;
      if (b.y < a.y) top = a.y - side;
      w = side;
      h = side;
    }

    if (tool === 'rect') {
      const o = new fabric.Rect({ left, top, width: w, height: h, fill: 'transparent',
        stroke, strokeWidth: width, name: 'Rectangle' } as any);
      o.data = { type: 'obstacle', shape: 'rect' };
      return o;
    }
    if (tool === 'circle') {
      const o = new fabric.Ellipse({ left, top, rx: w / 2, ry: h / 2, fill: 'transparent',
        stroke, strokeWidth: width, name: 'Circle' } as any);
      o.data = { type: 'obstacle', shape: 'ellipse' };
      return o;
    }
    if (tool === 'line') {
      let end = { x: b.x, y: b.y };
      if (shift) {
        // Snap to the nearest 45 degrees.
        const dx = b.x - a.x, dy = b.y - a.y;
        const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        const len = Math.hypot(dx, dy);
        end = { x: a.x + Math.cos(ang) * len, y: a.y + Math.sin(ang) * len };
      }
      const o = new fabric.Line([a.x, a.y, end.x, end.y], { stroke,
        strokeWidth: width, strokeLineCap: 'round', name: 'Track Straight' } as any);
      o.data = { type: 'straight',
        length: Math.round(Math.hypot(end.x - a.x, end.y - a.y)),
        angle: Math.round((Math.atan2(end.y - a.y, end.x - a.x) * 180) / Math.PI) };
      return o;
    }
    return null;
  }

  function updateShapePreview(fabric: any, canvas: any, opt: any) {
    const state = shapeRef.current;
    if (!state || state.tool === 'text') return;
    const end = canvas.getScenePoint(opt.e);
    if (state.preview) canvas.remove(state.preview);
    const preview = buildDragShape(fabric, state.tool, state.start, end, !!(opt.e as MouseEvent).shiftKey);
    if (!preview) return;
    preview.set({ selectable: false, evented: false, excludeFromExport: true, opacity: 0.7 });
    preview.data = { ...(preview.data || {}), __transient: true };
    state.preview = preview;
    canvas.add(preview);
    canvas.requestRenderAll();
  }

  /**
   * Finish a shape drag.
   *
   * A drag shorter than the threshold is treated as a click, and places a
   * default-sized shape centred on that point — so a single click still adds
   * something, but it lands where the user clicked rather than in the middle of
   * the canvas.
   */
  function commitShape(fabric: any, canvas: any, opt: any) {
    const state = shapeRef.current;
    shapeRef.current = null;
    if (!state) return;
    if (state.preview) { canvas.remove(state.preview); state.preview = null; }

    const end = canvas.getScenePoint(opt.e);
    const dragged = Math.hypot(end.x - state.start.x, end.y - state.start.y) >= DRAG_THRESHOLD;

    if (state.tool === 'text') {
      const t = new fabric.IText('Text', { left: state.start.x, top: state.start.y,
        fontSize: 24, fill: inkColor(),
        fontFamily: 'Inter, sans-serif', name: 'Text' } as any);
      canvas.add(t);
      canvas.setActiveObject(t);
      // Enter editing straight away, so typing types instead of firing the
      // single-key tool shortcuts.
      t.enterEditing?.();
      t.selectAll?.();
      canvas.requestRenderAll();
      applyTool('select');
      return;
    }

    const target = dragged
      ? end
      : { x: state.start.x + DEFAULT_SHAPE, y: state.start.y + DEFAULT_SHAPE };
    const origin = dragged
      ? state.start
      : { x: state.start.x - DEFAULT_SHAPE, y: state.start.y - DEFAULT_SHAPE };

    const obj = buildDragShape(fabric, state.tool, origin, target, !!(opt.e as MouseEvent).shiftKey);
    if (!obj) return;
    canvas.add(obj);
    canvas.setActiveObject(obj);
    canvas.requestRenderAll();
    applyTool('select');
  }

  function updateArcPreview(fabric: any, canvas: any, opt: any) {
    const state = arcRef.current;
    if (!state) return;
    const end = canvas.getScenePoint(opt.e);
    if (state.preview) canvas.remove(state.preview);

    const preview = buildArcPath(fabric, state.start.x, state.start.y, end.x, end.y, !!(opt.e as MouseEvent).shiftKey);
    preview.set({ selectable: false, evented: false, excludeFromExport: true, opacity: 0.7 });
    preview.data = { ...(preview.data || {}), __transient: true };
    state.preview = preview;
    canvas.add(preview);
    canvas.requestRenderAll();
  }

  function commitArc(fabric: any, canvas: any, opt: any) {
    const state = arcRef.current;
    arcRef.current = null;
    if (!state) return;
    if (state.preview) canvas.remove(state.preview);

    const end = canvas.getScenePoint(opt.e);
    if (Math.hypot(end.x - state.start.x, end.y - state.start.y) < 5) {
      canvas.requestRenderAll();
      return;
    }

    const arc = buildArcPath(fabric, state.start.x, state.start.y, end.x, end.y, !!(opt.e as MouseEvent).shiftKey);
    canvas.add(arc);
    canvas.requestRenderAll();
  }

  // ── Context menu ──────────────────────────────
  function openContextMenu(canvas: any, opt: any) {
    const ev = opt.e as MouseEvent;
    const target = opt.target;
    if (target && !canvas.getActiveObjects().includes(target)) {
      canvas.setActiveObject(target);
      canvas.requestRenderAll();
      handleSelection();
    }
    // The menu describes what was right-clicked, not what happens to be
    // selected elsewhere. Right-clicking empty canvas with an object still
    // selected used to offer "Bring to Front" for a thing the pointer was
    // nowhere near.
    setCtxMenu({ visible: true, x: ev.clientX, y: ev.clientY, onObject: !!target });
  }

  // ── Local draft ───────────────────────────────
  function persistLocalDraft() {
    const canvas = fabricRef.current;
    if (!canvas) return;
    try {
      const p = useEditorStore.getState().project;
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        projectId: p.id,
        name: p.name,
        trackWidth: p.trackWidth,
        unit: p.unit,
        canvasWidth: p.canvasWidth,
        canvasHeight: p.canvasHeight,
        design: serialize(canvas),
        savedAt: new Date().toISOString(),
      }));
    } catch {
      // Storage full or blocked — the cloud save path is unaffected.
    }
  }

  function clearLocalDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* nothing to clear */ }
  }

  /** Restores the last unsaved draft when the editor opens without a project id. */
  async function restoreLocalDraft(canvas: any): Promise<boolean> {
    let draft: any;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return false;
      draft = JSON.parse(raw);
    } catch {
      return false;
    }
    if (!draft || draft.projectId) return false;
    if (!draft.design?.objects?.length) return false;

    setProject({
      name: draft.name || 'Untitled Track',
      trackWidth: draft.trackWidth || 20,
      unit: draft.unit || 'mm',
      canvasWidth: draft.canvasWidth || 6000,
      canvasHeight: draft.canvasHeight || 6000,
    });

    isLoadingRef.current = true;
    try {
      await canvas.loadFromJSON(draft.design);
      canvas.renderAll();
      updateLayers();
      fitToContent();
      return true;
    } catch {
      return false;
    } finally {
      isLoadingRef.current = false;
    }
  }

  // ── Autosave ──────────────────────────────────
  function debouncedSave() {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(saveProject, 2000);
  }

  /**
   * A save that did not happen must never look like one that did.
   *
   * The work is kept in this tab either way, and the message names the actual
   * database complaint rather than a generic apology, so a failure is
   * diagnosable instead of merely disappointing.
   */
  function reportSaveFailure(error: { message?: string; code?: string } | Error) {
    persistLocalDraft();
    setSaveStatus('offline');
    const message =
      'message' in error && error.message ? error.message : 'The server rejected the save.';
    const code = 'code' in error && error.code ? ` (${error.code})` : '';
    setSaveNotice(`Could not save${code}: ${message} Your work is kept in this tab.`);
    console.error('[TrackForge] project save failed', error);
  }

  async function saveProject() {
    const canvas = fabricRef.current;
    if (!canvas) return;
    setSaveStatus('saving');

    const supabase = await getSupabase();
    if (!supabase) {
      persistLocalDraft();
      setSaveStatus('offline');
      setSaveNotice('Cloud save is not configured — your work is kept in this tab.');
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        // No session: say so instead of leaving the indicator stuck on "Saving...".
        persistLocalDraft();
        setSaveStatus('signed-out');
        setSaveNotice('Sign in to save — your work is kept in this tab.');
        return;
      }

      const designJson = serialize(canvas);
      const { project: proj } = useEditorStore.getState();

      if (proj.id) {
        const { error } = await supabase.from('projects').update({
          design_json: designJson,
          name: proj.name,
          line_width: proj.trackWidth,
          unit: proj.unit,
          updated_at: new Date().toISOString(),
        }).eq('id', proj.id);
        if (error) return reportSaveFailure(error);
      } else {
        const { data, error } = await supabase.from('projects').insert({
          owner_id: user.id,
          name: proj.name,
          design_json: designJson,
          line_width: proj.trackWidth,
          unit: proj.unit,
          canvas_width: proj.canvasWidth,
          canvas_height: proj.canvasHeight,
          status: 'draft',
        }).select().single();

        // Never fall through to "Saved" on a failed write. Discarding this
        // error is how the editor came to report success for months while the
        // insert was rejected by a broken database trigger on every attempt.
        if (error || !data) {
          return reportSaveFailure(error ?? new Error('The server accepted the request but returned no project.'));
        }

        setProject({ id: data.id });
        window.history.replaceState({}, '', `/app/editor/${data.id}`);
      }

      setSaveStatus('saved');
      setSaveNotice(null);
      setDraftRestored(false);
      clearLocalDraft();
    } catch {
      persistLocalDraft();
      setSaveStatus('offline');
      setSaveNotice('Could not reach the server — your work is kept in this tab.');
    }
  }

  async function loadProject(id: string, canvas: any) {
    try {
      isLoadingRef.current = true;
      const supabase = await getSupabase();
      if (!supabase) { isLoadingRef.current = false; return; }

      const { data } = await supabase.from('projects').select('*').eq('id', id).single();
      if (!data) { isLoadingRef.current = false; return; }

      setProject({
        id: data.id,
        name: data.name,
        trackWidth: data.line_width || 20,
        unit: data.unit || 'mm',
        canvasWidth: data.canvas_width || 6000,
        canvasHeight: data.canvas_height || 6000,
      });

      if (data.design_json && typeof data.design_json === 'object' && Object.keys(data.design_json).length > 0) {
        await canvas.loadFromJSON(data.design_json);
        canvas.renderAll();
        updateLayers();
        // Frame what was loaded. A 3 m template at 1:1 is 3000 px wide, so
        // without this the user opens a template and sees a tenth of it.
        fitToContent();
      }
      isLoadingRef.current = false;

      await supabase.from('projects').update({ last_opened_at: new Date().toISOString() }).eq('id', id);
    } catch {
      isLoadingRef.current = false;
    }
  }

  // ── Notices ───────────────────────────────────
  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(null), 5000);
  }, []);

  // ── Tool Actions ──────────────────────────────
  /**
   * In-progress shape drag.
   *
   * Rectangle, Circle, Line and Text used to call `addShape`, which placed a
   * fixed-size object at the canvas CENTRE and switched straight back to
   * Select. Dragging a rectangle in one corner and a circle in another put both
   * on top of each other in the middle: the tools looked like drawing tools,
   * showed a crosshair, and behaved like stamps. They now draw where you drag,
   * with a live preview, following the same pattern the Arc tool already used.
   */
  const shapeRef = useRef<{ tool: Tool; start: { x: number; y: number }; preview: any } | null>(null);

  const applyTool = useCallback((tool: Tool) => {
    setTool(tool);
    const canvas = fabricRef.current;
    if (!canvas) return;

    canvas.isDrawingMode = false;
    canvas.selection = false;
    canvas.skipTargetFind = false;
    canvas.defaultCursor = 'crosshair';
    canvas.hoverCursor = 'crosshair';

    switch (tool) {
      case 'select':
        canvas.selection = true;
        canvas.defaultCursor = 'default';
        canvas.hoverCursor = 'move';
        break;
      case 'hand':
        canvas.skipTargetFind = true;
        canvas.defaultCursor = 'grab';
        canvas.hoverCursor = 'grab';
        break;
      case 'pen':
        canvas.isDrawingMode = true;
        configureBrush(canvas);
        break;
      case 'arc':
      case 'rect':
      case 'circle':
      case 'line':
      case 'text':
        // Drags must draw, not grab objects.
        canvas.skipTargetFind = true;
        break;
      case 'eraser':
        canvas.skipTargetFind = true;
        canvas.defaultCursor = 'cell';
        canvas.hoverCursor = 'cell';
        break;
    }
  }, []);

  /** Toolbar, keyboard and command palette all route through here. */
  const handleToolCommand = useCallback((tool: Tool) => {
    if (tool === 'measure') { showNotice(MEASURE_DISABLED); return; }
    applyTool(tool);
  }, [applyTool, showNotice]);

  // ── Zoom ──────────────────────────────────────
  const zoomIn = useCallback(() => {
    const z = ui.zoom;
    const idx = ZOOM_LEVELS.findIndex(l => l > z);
    const next = idx >= 0 ? ZOOM_LEVELS[idx] : ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
    fabricRef.current?.setZoom(next);
    setZoom(next);
  }, [ui.zoom]);

  const zoomOut = useCallback(() => {
    const z = ui.zoom;
    const idx = ZOOM_LEVELS.findLastIndex(l => l < z);
    const next = idx >= 0 ? ZOOM_LEVELS[idx] : ZOOM_LEVELS[0];
    fabricRef.current?.setZoom(next);
    setZoom(next);
  }, [ui.zoom]);

  /** Back to 1:1, viewport at the origin. This is what the Reset button says. */
  const zoomReset = useCallback(() => {
    fabricRef.current?.setZoom(1);
    fabricRef.current?.setViewportTransform([1, 0, 0, 1, 0, 0]);
    setZoom(1);
  }, []);

  /**
   * Actually fit the drawing to the viewport.
   *
   * There was no such function. "Zoom to Fit" in the context menu, and the
   * zoom applied when a project opened, both reset to 100% — and at 100% one
   * canvas unit is one pixel, so a 3 m track needs 3000 px of viewport. Opening
   * the Spiral Challenge template showed about a tenth of it: a fragment of a
   * curve in the corner of an otherwise empty canvas, which reads as a broken
   * template rather than a zoomed-in one.
   */
  const fitToContent = useCallback((padding = 80) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const objects = canvas.getObjects().filter((o: any) => !o.data?.__transient);
    if (objects.length === 0) { zoomReset(); return; }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const o of objects) {
      const r = o.getBoundingRect(true, true);
      minX = Math.min(minX, r.left);
      minY = Math.min(minY, r.top);
      maxX = Math.max(maxX, r.left + r.width);
      maxY = Math.max(maxY, r.top + r.height);
    }
    const w = maxX - minX;
    const h = maxY - minY;
    if (!(w > 0 && h > 0)) { zoomReset(); return; }

    const vw = (canvas.width || 800) - padding * 2;
    const vh = (canvas.height || 600) - padding * 2;
    const zoom = Math.max(0.02, Math.min(ZOOM_LEVELS[ZOOM_LEVELS.length - 1], Math.min(vw / w, vh / h)));

    canvas.setZoom(zoom);
    // Centre the content: translate so the drawing's midpoint lands on the
    // viewport's midpoint, in the zoomed coordinate space.
    canvas.setViewportTransform([
      zoom, 0, 0, zoom,
      (canvas.width || 800) / 2 - ((minX + maxX) / 2) * zoom,
      (canvas.height || 600) / 2 - ((minY + maxY) / 2) * zoom,
    ]);
    canvas.requestRenderAll();
    setZoom(zoom);
  }, [zoomReset]);


  // ── Delete ────────────────────────────────────
  const deleteSelected = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    canvas.getActiveObjects().forEach((o: any) => canvas.remove(o));
    canvas.discardActiveObject();
    canvas.renderAll();
  }, []);

  // ── Undo / Redo ───────────────────────────────
  const restoreSnapshot = useCallback(async (json: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    isLoadingRef.current = true;
    try {
      await canvas.loadFromJSON(JSON.parse(json));
      canvas.renderAll();
      updateLayers();
    } catch {
      // Corrupt snapshot — leave the canvas as it is rather than blanking the design.
    } finally {
      isLoadingRef.current = false;
    }
  }, []);

  const handleUndo = useCallback(() => {
    const json = undo();
    if (json) void restoreSnapshot(json);
  }, [restoreSnapshot]);

  const handleRedo = useCallback(() => {
    const json = redo();
    if (json) void restoreSnapshot(json);
  }, [restoreSnapshot]);

  // ── Export ─────────────────────────────────────
  const exportPNG = useCallback((multiplier = 2) => {
    void exportRaster(fabricRef.current, 'png', multiplier, project.name, 1, setSaveNotice);
  }, [project.name]);

  const exportSVG = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const svg = canvas.toSVG();
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.download = `${project.name || 'track'}.svg`;
    a.href = URL.createObjectURL(blob);
    a.click();
  }, [project.name]);

  /**
   * Export a real vector PDF.
   *
   * This used to call `jsPDF.html()`, which rasterises through html2canvas —
   * so a button labelled "Vector PDF" produced a bitmap, and in practice
   * produced nothing at all, because html2canvas failed to load and `.html()`
   * renders a detached SVG element blank. It now draws the geometry with
   * jsPDF's vector primitives, read from the same track model the validator
   * uses (§162), at a stated scale on a titled sheet (§93, §94).
   */
  /** Snapshot the design and open the preview §94 requires before printing. */
  const openPrintDialog = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const p = useEditorStore.getState().project;
    const model = extractTrackModel(serialize(canvas), {
      arenaWidthMm: p.canvasWidth,
      arenaHeightMm: p.canvasHeight,
      trackWidthMm: p.trackWidth,
    });
    if (model.elements.length === 0) {
      setSaveNotice('Nothing to export yet — draw a track first.');
      return;
    }
    setPrintModel(model);
    setPrintOptions((o) => ({ ...o, projectName: p.name || 'track' }));
    setPrintDialogOpen(true);
  }, []);

  const exportPDF = useCallback(() => {
    if (!printModel) return;
    const name = printOptions.projectName || 'track';
    buildTrackPDF(printModel, printOptions).save(`${name}.pdf`);
    setPrintDialogOpen(false);
  }, [printModel, printOptions]);

  const exportWebP = useCallback((multiplier = 2) => {
    void exportRaster(fabricRef.current, 'webp', multiplier, project.name, 0.9, setSaveNotice);
  }, [project.name]);

  const exportJSON = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const json = JSON.stringify(serialize(canvas), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.download = `${project.name || 'track'}.tfg`;
    a.href = URL.createObjectURL(blob);
    a.click();
  }, [project.name]);

  const importTFG = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.tfg,.json';
    input.onchange = (e: any) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const canvas = fabricRef.current;
        if (!canvas) return;
        try {
          const json = JSON.parse(ev.target?.result as string);
          isLoadingRef.current = true;
          await canvas.loadFromJSON(json);
          canvas.renderAll();
          updateLayers();
          isLoadingRef.current = false;
          pushHistory(JSON.stringify(serialize(canvas)));
          persistLocalDraft();
        } catch (err) {
          isLoadingRef.current = false;
          console.error("Failed to parse file", err);
          alert("Invalid project file");
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }, [pushHistory]);

  // ── Validation ────────────────────────────────
  const runValidation = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    // The document is millimetre-native (store defaults: 6000 mm arena, 20 mm
    // line), so the arena and the radius guideline are real values, not
    // invented ones. They come from the project, never from the viewport.
    const p = useEditorStore.getState().project;
    const result = validateTrack(serialize(canvas), {
      canvasWidth: p.canvasWidth,
      canvasHeight: p.canvasHeight,
      trackWidth: p.trackWidth,
    });
    setValidation(result);
    setValidationOpen(true);
  }, []);

  const highlightObject = useCallback((index: number) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = canvas.getObjects()[index];
    if (!obj) return;
    applyTool('select');
    canvas.discardActiveObject();
    canvas.setActiveObject(obj);
    canvas.requestRenderAll();
    handleSelection();
  }, [applyTool]);

  // ── Action dispatcher (command palette + context menu) ──
  const runAction = useCallback(async (action: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const cx = (canvas.width || 800) / 2;
    const cy = (canvas.height || 600) / 2;
    const trackWidth = useEditorStore.getState().project.trackWidth;

    const addComponent = async (factory: Promise<any>) => {
      const obj = await factory;
      if (!obj) return;
      canvas.add(obj);
      canvas.setActiveObject(obj);
      canvas.requestRenderAll();
      applyTool('select');
    };

    switch (action) {
      case 'undo': handleUndo(); break;
      case 'redo': handleRedo(); break;
      case 'copy': await ops.copy(canvas); break;
      case 'paste': await ops.paste(canvas); break;
      case 'duplicate': await ops.duplicate(canvas); break;
      case 'delete': deleteSelected(); break;
      case 'selectAll': ops.selectAll(canvas); handleSelection(); break;
      case 'group': ops.group(canvas); handleSelection(); break;
      case 'ungroup': ops.ungroup(canvas); handleSelection(); break;
      case 'lock': ops.lock(canvas); markDirty(); break;
      case 'unlock': ops.unlock(canvas); markDirty(); break;
      case 'align-left': ops.align(canvas, 'left'); markDirty(); break;
      case 'align-center-h': ops.align(canvas, 'center-h'); markDirty(); break;
      case 'align-right': ops.align(canvas, 'right'); markDirty(); break;
      case 'align-top': ops.align(canvas, 'top'); markDirty(); break;
      case 'align-center-v': ops.align(canvas, 'center-v'); markDirty(); break;
      case 'align-bottom': ops.align(canvas, 'bottom'); markDirty(); break;
      case 'flipH': ops.flipHorizontal(canvas); markDirty(); break;
      case 'flipV': ops.flipVertical(canvas); markDirty(); break;
      case 'rotate90': ops.rotate(canvas, 90); markDirty(); handleSelection(); break;
      case 'bringToFront': ops.bringToFront(canvas); markDirty(); break;
      case 'sendToBack': ops.sendToBack(canvas); markDirty(); break;
      case 'toggleGrid': setGridVisible(!useEditorStore.getState().ui.gridVisible); break;
      case 'zoomFit': fitToContent(); break;
      case 'zoomIn': zoomIn(); break;
      case 'zoomOut': zoomOut(); break;
      case 'exportPNG': exportPNG(2); break;
      case 'exportSVG': exportSVG(); break;
      case 'exportJSON': exportJSON(); break;
      case 'exportPDF': openPrintDialog(); break;
      case 'save': await saveProject(); break;
      case 'addStart': await addComponent(createStartFinish(cx, cy, 100, 60, 'start')); break;
      case 'addFinish': await addComponent(createStartFinish(cx, cy, 100, 60, 'finish')); break;
      case 'addCheckpoint': await addComponent(createCheckpoint(cx, cy, 60, 'CP1')); break;
      case 'addJunctionT': await addComponent(createJunction(cx, cy, 120, 't', { trackWidth, strokeColor: inkColor() })); break;
      case 'addCrossing': await addComponent(createJunction(cx, cy, 120, 'x', { trackWidth, strokeColor: inkColor() })); break;
      case 'addGap': await addComponent(createGap(cx, cy, 40)); break;
      case 'validate': runValidation(); break;
    }
  }, [applyTool, deleteSelected, handleUndo, handleRedo, zoomIn, zoomOut, fitToContent,
      exportPNG, exportSVG, exportJSON, openPrintDialog, runValidation, setGridVisible]);

  // ── Property Update ───────────────────────────
  const updateProperty = useCallback((key: string, value: any) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active) return;

    if (key === 'left' || key === 'top') {
      active.set(key, Number(value));
    } else if (key === 'width') {
      active.set('scaleX', Number(value) / (active.width || 1));
    } else if (key === 'height') {
      active.set('scaleY', Number(value) / (active.height || 1));
    } else if (key === 'angle') {
      active.set('angle', Number(value));
    } else if (key === 'opacity') {
      active.set('opacity', Number(value) / 100);
    } else {
      active.set(key, value);
    }

    active.setCoords();
    canvas.renderAll();
    handleSelection();
  }, []);

  // Keep the pen brush in step with the track width
  useEffect(() => {
    configureBrush(fabricRef.current);
  }, [project.trackWidth]);

  // ── Keyboard Shortcuts ────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;

      // Typing into a text object must type, not fire tool shortcuts. Without
      // this, entering "LAP 1" on the canvas selects the Line tool, the Arc
      // tool and the Pen tool, and leaves stray geometry behind.
      const editingText = fabricRef.current?.getActiveObject?.();
      if (editingText && (editingText as any).isEditing) return;

      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // '?' toggles the shortcuts overlay from anywhere
      if (key === '?') { e.preventDefault(); setShortcutsOpen(o => !o); return; }

      // While an overlay owns the screen, do not fire editor shortcuts behind it
      if (shortcutsOpen || ui.commandPaletteOpen || printDialogOpen) {
        if (key === 'escape') { setShortcutsOpen(false); setCommandPaletteOpen(false); setPrintDialogOpen(false); }
        if (!(ctrl && key === 'k')) return;
      }

      // Ctrl shortcuts
      if (ctrl) {
        if (key === 'z' && !e.shiftKey) { e.preventDefault(); handleUndo(); return; }
        if (key === 'z' && e.shiftKey) { e.preventDefault(); handleRedo(); return; }
        if (key === 'y') { e.preventDefault(); handleRedo(); return; }
        if (key === 's') { e.preventDefault(); saveProject(); return; }
        if (key === 'k') { e.preventDefault(); toggleCommandPalette(); return; }
        if (key === 'c') { e.preventDefault(); void runAction('copy'); return; }
        if (key === 'v') { e.preventDefault(); void runAction('paste'); return; }
        if (key === 'd') { e.preventDefault(); void runAction('duplicate'); return; }
        if (key === 'g') { e.preventDefault(); void runAction(e.shiftKey ? 'ungroup' : 'group'); return; }
        if (key === 'a') { e.preventDefault(); void runAction('selectAll'); return; }
        if (key === '0') { e.preventDefault(); fitToContent(); return; }
        return;
      }

      if (key === 'escape') { setCtxMenu(m => (m.visible ? { ...m, visible: false } : m)); setValidationOpen(false); return; }

      // Tool shortcuts
      const toolMap: Record<string, Tool> = { v: 'select', h: 'hand', p: 'pen', l: 'line', a: 'arc', r: 'rect', c: 'circle', t: 'text', m: 'measure', e: 'eraser' };
      if (toolMap[key]) { handleToolCommand(toolMap[key]); return; }

      // Other shortcuts
      if (key === 'g') { setGridVisible(!ui.gridVisible); return; }
      if (key === 'delete' || key === 'backspace') { deleteSelected(); return; }
      if (key === '=' || key === '+') { zoomIn(); return; }
      if (key === '-') { zoomOut(); return; }
      if (key === ' ') { e.preventDefault(); applyTool('hand'); return; }
    };

    const upHandler = (e: KeyboardEvent) => {
      if (e.key === ' ' && ui.activeTool === 'hand') applyTool('select');
    };

    window.addEventListener('keydown', handler);
    window.addEventListener('keyup', upHandler);
    return () => { window.removeEventListener('keydown', handler); window.removeEventListener('keyup', upHandler); };
  }, [ui.activeTool, ui.gridVisible, ui.commandPaletteOpen, shortcutsOpen, printDialogOpen,
      handleUndo, handleRedo, deleteSelected, zoomIn, zoomOut, fitToContent, applyTool,
      handleToolCommand, runAction]);

  const saveInfo = SAVE_STATUS[ui.saveStatus];

  // Context menu items are built from the live selection at open time
  const activeObject = ctxMenu.visible && ctxMenu.onObject ? fabricRef.current?.getActiveObject() : null;
  const contextItems = ctxMenu.visible
    ? getEditorContextMenuItems({
        hasSelection: !!activeObject,
        selectionCount: activeObject ? (fabricRef.current?.getActiveObjects().length || 1) : 0,
        isGroup: activeObject?.type === 'group',
        isLocked: !!(activeObject?.lockMovementX && activeObject?.lockMovementY),
        onAction: (action: string) => { void runAction(action); },
      })
    : [];

  return (
    <div ref={containerRef} className="flex h-screen w-full bg-gray-50 dark:bg-[#0B1220] transition-colors duration-200 overflow-hidden" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* ── Left Toolbar ── */}
      <div className="flex flex-col items-center w-14 bg-white dark:bg-[#0A0F1C] border-r border-gray-200 dark:border-white/5 py-3 gap-0.5 shrink-0 transition-colors duration-200">
        <a href="/app" className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 transition-all mb-3" title="Dashboard">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
        </a>

        <button
          onClick={() => setComponentsOpen(o => !o)}
          aria-pressed={componentsOpen}
          aria-controls="track-components-dock"
          className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm transition-all ${
            componentsOpen ? 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-400' : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5'
          }`}
          title="Track components"
        >
          ⊞
        </button>
        <div className="w-8 h-px bg-gray-200 dark:bg-white/5 my-2" />

        {TOOLS.map(tool => (
          <button
            key={tool.id}
            onClick={() => {
              if (tool.disabled) { showNotice(tool.disabled); return; }
              handleToolCommand(tool.id);
            }}
            aria-disabled={tool.disabled ? true : undefined}
            aria-pressed={tool.disabled ? undefined : ui.activeTool === tool.id}
            className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm transition-all ${
              tool.disabled
                ? 'text-gray-500 dark:text-gray-500 opacity-40 cursor-not-allowed'
                : ui.activeTool === tool.id
                  ? 'bg-emerald-500/20 text-emerald-500 dark:text-emerald-400'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5'
            }`}
            title={tool.disabled ? tool.disabled : `${tool.label} (${tool.shortcut})`}
          >
            <ToolIcon name={tool.id} />
          </button>
        ))}

        <div className="flex-1" />

        <button onClick={() => setShortcutsOpen(true)} className="w-10 h-10 rounded-xl flex items-center justify-center text-xs text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 transition-all" title="Keyboard shortcuts (?)">
          ?
        </button>

        {/* Undo/Redo */}
        <button onClick={handleUndo} className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 transition-all" title="Undo (Ctrl+Z)" disabled={history.undoStack.length < 2}>
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a5 5 0 015 5v2M3 10l4-4M3 10l4 4" /></svg>
        </button>
        <button onClick={handleRedo} className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 transition-all" title="Redo (Ctrl+Y)" disabled={history.redoStack.length === 0}>
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 10H11a5 5 0 00-5 5v2M21 10l-4-4M21 10l-4 4" /></svg>
        </button>
      </div>

      {/* ── Track Components Dock ── */}
      {componentsOpen && (
        <aside id="track-components-dock" aria-label="Track components" className="flex flex-col w-[220px] bg-white dark:bg-[#0A0F1C] border-r border-gray-200 dark:border-white/5 shrink-0 transition-colors duration-200">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-200 dark:border-white/5">
            <h2 className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Components</h2>
            <button onClick={() => setComponentsOpen(false)} className="w-6 h-6 rounded-lg text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 text-xs" title="Close components">✕</button>
          </div>
          <div className="flex-1 min-h-0">
            <TrackComponentsPanel
              canvasRef={fabricRef}
              onComponentAdded={() => { applyTool('select'); updateLayers(); }}
            />
          </div>
        </aside>
      )}

      {/* ── Canvas Area ── */}
      <div className="flex-1 flex flex-col min-w-0 relative bg-gray-100 dark:bg-transparent">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between min-h-[48px] py-2 px-4 bg-white dark:bg-[#0A0F1C] border-b border-gray-200 dark:border-white/5 shrink-0 transition-colors duration-200 gap-2">
          <div className="flex items-center gap-3 flex-wrap">
            <input
              type="text"
              value={project.name}
              onChange={(e) => setProjectName(e.target.value)}
              onBlur={() => debouncedSave()}
              aria-label="Project name"
              className="bg-transparent text-gray-900 dark:text-white text-sm font-medium focus:outline-none focus:bg-gray-100 dark:focus:bg-white/5 px-2 py-1 rounded-lg border border-transparent focus:border-gray-200 dark:focus:border-white/10 w-32 sm:w-48"
            />
            <span className={`flex items-center gap-1.5 text-xs ${saveInfo.color}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${saveInfo.dot}`} />
              {saveInfo.label}
            </span>
            {saveNotice && (
              <span role="status" className="flex items-center gap-2 text-[11px] text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg px-2 py-1">
                {saveNotice}
                {ui.saveStatus === 'signed-out' && (
                  <a href="/login" className="text-emerald-600 dark:text-emerald-400 font-medium underline underline-offset-2">Sign in</a>
                )}
              </span>
            )}
            {draftRestored && (
              <span role="status" className="flex items-center gap-2 text-[11px] text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border border-cyan-500/20 rounded-lg px-2 py-1">
                Restored unsaved work from this browser
                <button onClick={() => setDraftRestored(false)} className="text-gray-500 hover:text-gray-900 dark:hover:text-white" title="Dismiss">✕</button>
              </span>
            )}
            {notice && (
              <span role="status" aria-live="polite" className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2 py-1">
                {notice}
              </span>
            )}
          </div>

            <div className="flex flex-wrap items-center gap-1 sm:gap-2 ml-auto">
            <button onClick={runValidation}
              aria-expanded={validationOpen}
              className={`px-2 py-1.5 sm:px-2.5 rounded-lg text-xs font-medium transition-all ${validationOpen ? 'bg-emerald-500/10 text-emerald-500 dark:text-emerald-400' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
              title="Validate the current track">
              Validate
            </button>
            <button onClick={() => setGridVisible(!ui.gridVisible)}
              aria-pressed={ui.gridVisible}
              className={`px-2 py-1.5 sm:px-2.5 rounded-lg text-xs font-medium transition-all ${ui.gridVisible ? 'bg-emerald-500/10 text-emerald-500 dark:text-emerald-400' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}>
              Grid
            </button>
            <button onClick={() => setSnapEnabled(!ui.snapEnabled)}
              aria-pressed={ui.snapEnabled}
              className={`px-2 py-1.5 sm:px-2.5 rounded-lg text-xs font-medium transition-all ${ui.snapEnabled ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}>
              Snap
            </button>

            <div className="hidden sm:flex items-center gap-1 ml-2 border-l border-gray-200 dark:border-white/5 pl-2">
              <button onClick={zoomOut} className="w-7 h-7 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 flex items-center justify-center text-sm" title="Zoom out (−)">−</button>
              <span className="text-xs text-gray-600 dark:text-gray-400 w-12 text-center font-mono">{Math.round(ui.zoom * 100)}%</span>
              <button onClick={zoomIn} className="w-7 h-7 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 flex items-center justify-center text-sm" title="Zoom in (+)">+</button>
              <button onClick={() => fitToContent()} className="w-7 h-7 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 flex items-center justify-center text-xs" title="Zoom to fit (Ctrl+0)">⊡</button>
            </div>

            {/* Export Dropdown */}
            <div className="relative ml-2 group z-50">
              <button className="px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-xs font-semibold hover:bg-emerald-600 transition-all">
                Export / Save ▾
              </button>
              <div className="absolute right-0 top-full mt-1 w-48 bg-white dark:bg-[#0A0F1C] border border-gray-200 dark:border-white/10 rounded-xl shadow-2xl opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-all py-1">
                <button onClick={importTFG} className="w-full px-4 py-2 text-left text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-white/5 transition-all">Open Project (.tfg)</button>
                <button onClick={exportJSON} className="w-full px-4 py-2 text-left text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-white/5 transition-all">Save Project (.tfg)</button>
                <div className="h-px bg-gray-200 dark:bg-white/5 my-1" />
                <button onClick={() => exportPNG(1)} className="w-full px-4 py-2 text-left text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 transition-all">Export as PNG (1x)</button>
                <button onClick={() => exportPNG(4)} className="w-full px-4 py-2 text-left text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 transition-all">Export as PNG (High Res)</button>
                <button onClick={() => exportWebP(4)} className="w-full px-4 py-2 text-left text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 transition-all">Export as WebP</button>
                <div className="h-px bg-gray-200 dark:bg-white/5 my-1" />
                <button onClick={exportSVG} className="w-full px-4 py-2 text-left text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 transition-all">Adobe Illustrator (SVG)</button>
                <button onClick={openPrintDialog} className="w-full px-4 py-2 text-left text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 transition-all">Vector PDF…</button>
              </div>
            </div>
          </div>
        </div>

        {/* Canvas */}
        <div ref={wrapperRef} className="flex-1 relative overflow-hidden bg-white dark:bg-[#101828] transition-colors duration-200" style={{
          backgroundImage: ui.gridVisible
            ? `linear-gradient(rgba(128,128,128,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(128,128,128,0.1) 1px, transparent 1px)`
            : 'none',
          backgroundSize: `${ui.gridSize}px ${ui.gridSize}px`,
        }}>
          <canvas ref={canvasRef} />
        </div>

        {/* Validation results */}
        <ValidationPanel
          result={validation}
          open={validationOpen}
          onClose={() => setValidationOpen(false)}
          onHighlightObject={highlightObject}
        />

        <PrintDialog
          open={printDialogOpen}
          model={printModel}
          options={printOptions}
          onChange={setPrintOptions}
          onExport={exportPDF}
          onClose={() => setPrintDialogOpen(false)}
        />

        {/* Bottom Status Bar */}
        <div className="hidden sm:flex items-center justify-between h-7 px-4 bg-white dark:bg-[#0A0F1C] border-t border-gray-200 dark:border-white/5 shrink-0 transition-colors duration-200">
          <div className="flex items-center gap-4 text-[11px] text-gray-500 dark:text-gray-500 font-mono">
            <span>{project.unit}</span>
            <span>W: {project.trackWidth}{project.unit}</span>
            <span>{project.canvasWidth}×{project.canvasHeight}</span>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-gray-500 font-mono">
            <span>{ui.selectedCount > 0 ? `${ui.selectedCount} selected` : 'No selection'}</span>
            <span>{Math.round(ui.zoom * 100)}%</span>
            <span>H: {history.undoStack.length} / R: {history.redoStack.length}</span>
          </div>
        </div>
      </div>

      {/* ── Right Panel ── */}
      <div className="hidden md:flex w-[260px] bg-white dark:bg-[#0A0F1C] border-l border-gray-200 dark:border-white/5 flex-col shrink-0 transition-colors duration-200">
        <div className="flex border-b border-gray-200 dark:border-white/5">
          <button onClick={togglePropertiesPanel}
            aria-pressed={ui.propertiesPanelOpen}
            className={`flex-1 py-3 text-xs font-medium transition-all ${ui.propertiesPanelOpen ? 'text-emerald-500 dark:text-emerald-400 border-b-2 border-emerald-500 dark:border-emerald-400' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}>
            Properties
          </button>
          <button onClick={toggleLayersPanel}
            aria-pressed={ui.layersPanelOpen}
            className={`flex-1 py-3 text-xs font-medium transition-all ${ui.layersPanelOpen ? 'text-emerald-500 dark:text-emerald-400 border-b-2 border-emerald-500 dark:border-emerald-400' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}>
            Layers ({layers.length})
          </button>
        </div>

        {/* Properties Panel */}
        {ui.propertiesPanelOpen && (
          <div className="flex-1 overflow-y-auto p-4">
            {!selectedProps ? (
              <div className="text-center py-8">
                <p className="text-xs text-gray-500 dark:text-gray-500">Select an object to edit its properties</p>
                <p className="text-[10px] text-gray-600 dark:text-gray-400 dark:text-gray-600 mt-2">Tip: Draw shapes with R, C, L, T keys</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-[10px] text-emerald-600 dark:text-emerald-400 uppercase tracking-wider font-semibold mb-2">{selectedProps.type}</div>

                <div>
                  <label className="block text-[10px] font-medium text-gray-500 mb-1 uppercase tracking-wider">Position</label>
                  <div className="grid grid-cols-2 gap-2">
                    <PropInput label="X" value={selectedProps.left} onChange={(v) => updateProperty('left', v)} />
                    <PropInput label="Y" value={selectedProps.top} onChange={(v) => updateProperty('top', v)} />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-gray-500 mb-1 uppercase tracking-wider">Size</label>
                  <div className="grid grid-cols-2 gap-2">
                    <PropInput label="W" value={selectedProps.width} onChange={(v) => updateProperty('width', v)} />
                    <PropInput label="H" value={selectedProps.height} onChange={(v) => updateProperty('height', v)} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-medium text-gray-500 mb-1 uppercase tracking-wider">Rotation</label>
                    <PropInput label="°" value={selectedProps.angle} onChange={(v) => updateProperty('angle', v)} />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-gray-500 mb-1 uppercase tracking-wider">Opacity</label>
                    <PropInput label="%" value={selectedProps.opacity} onChange={(v) => updateProperty('opacity', v)} />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-gray-500 dark:text-gray-500 mb-1 uppercase tracking-wider">Stroke</label>
                  <div className="flex items-center gap-2">
                    <input type="color" aria-label="Stroke colour" value={selectedProps.stroke} onChange={(e) => updateProperty('stroke', e.target.value)} className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 cursor-pointer" />
                    <PropInput label="px" value={selectedProps.strokeWidth} onChange={(v) => updateProperty('strokeWidth', Number(v))} />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-gray-500 dark:text-gray-500 mb-1 uppercase tracking-wider">Fill</label>
                  <div className="flex items-center gap-2">
                    <input type="color" aria-label="Fill colour" value={selectedProps.fill === 'transparent' ? '#ffffff' : selectedProps.fill} onChange={(e) => updateProperty('fill', e.target.value)} className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 cursor-pointer" />
                    <button onClick={() => updateProperty('fill', 'transparent')} className="px-2 py-1.5 text-[10px] rounded-lg bg-gray-100 dark:bg-white/5 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white border border-gray-200 dark:border-white/10">
                      None
                    </button>
                  </div>
                </div>

                <button onClick={deleteSelected} className="w-full px-3 py-2 rounded-lg bg-red-500/10 text-red-400 text-xs font-medium hover:bg-red-500/20 border border-red-500/20 transition-all mt-4">
                  Delete (Del)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Layers Panel */}
        {ui.layersPanelOpen && (
          <div className="flex-1 overflow-y-auto p-2">
            {layers.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-xs text-gray-500 dark:text-gray-500">No objects on canvas</p>
              </div>
            ) : (
              <div className="space-y-0.5">
                {layers.map((layer, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      const canvas = fabricRef.current;
                      if (!canvas) return;
                      const objects = canvas.getObjects();
                      const obj = objects[layer.index];
                      if (obj) { canvas.setActiveObject(obj); canvas.renderAll(); handleSelection(); }
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white transition-all text-left"
                  >
                    <span className="w-4 text-center text-[10px] text-gray-500 dark:text-gray-600">{layer.index}</span>
                    <span className="truncate flex-1">{layer.name}</span>
                    <span className="text-[10px] text-gray-500 dark:text-gray-600">{layer.type}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Track Settings */}
        <div className="border-t border-gray-200 dark:border-white/5 p-4 space-y-3 shrink-0">
          <h3 className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Track</h3>
          <div className="flex items-center gap-2">
            <input type="number" value={project.trackWidth} min={1} max={200} aria-label="Track width"
              onChange={(e) => setProject({ trackWidth: Number(e.target.value) })}
              className="flex-1 px-2 py-1.5 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs w-20" />
            <select value={project.unit} onChange={(e) => setProject({ unit: e.target.value as any })} aria-label="Unit"
              className="px-2 py-1.5 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 text-xs">
              <option value="mm">mm</option>
              <option value="cm">cm</option>
              <option value="m">m</option>
              <option value="inch">in</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── Overlays ── */}
      <CommandPalette
        open={ui.commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onToolChange={handleToolCommand}
        onAction={(action: string) => { void runAction(action); }}
      />

      <KeyboardShortcutsHelp open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <ContextMenu
        x={ctxMenu.x}
        y={ctxMenu.y}
        visible={ctxMenu.visible}
        onClose={() => setCtxMenu(m => ({ ...m, visible: false }))}
        items={contextItems}
      />
    </div>
  );
}

// ── Prop Input Component ────────────────────────
function PropInput({ label, value, onChange }: { label: string; value: number | string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-1">
      <span className="text-[10px] text-gray-500 dark:text-gray-600 w-3">{label}</span>
      <input
        type="number"
        value={value}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        className="flex-1 px-2 py-1.5 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs min-w-0"
      />
    </div>
  );
}
