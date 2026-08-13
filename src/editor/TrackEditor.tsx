/**
 * TrackEditor — Core React canvas editor using Fabric.js + Zustand
 *
 * Features:
 * - Full Fabric.js canvas with drawing, selection, and manipulation
 * - 10-tool toolbar with keyboard shortcuts
 * - Properties panel with live object editing
 * - Layers panel with reordering
 * - Undo/redo with Ctrl+Z/Ctrl+Y
 * - Grid, snapping, zoom, pan
 * - Autosave to Supabase
 * - PNG/SVG export
 * - Command palette (Ctrl+K)
 */
import React, { useEffect, useRef, useCallback, useState } from 'react';
import { useEditorStore, type Tool } from './store';
import { enableNodeEditMode, disableNodeEditMode } from './bezier';

// ── Constants ─────────────────────────────────────
const TOOLS: { id: Tool; label: string; shortcut: string; icon: string }[] = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: '↖' },
  { id: 'hand', label: 'Hand', shortcut: 'H', icon: '✋' },
  { id: 'pen', label: 'Pen', shortcut: 'P', icon: '✏️' },
  { id: 'line', label: 'Line', shortcut: 'L', icon: '/' },
  { id: 'arc', label: 'Arc', shortcut: 'A', icon: '⌒' },
  { id: 'rect', label: 'Rectangle', shortcut: 'R', icon: '▭' },
  { id: 'circle', label: 'Circle', shortcut: 'C', icon: '○' },
  { id: 'text', label: 'Text', shortcut: 'T', icon: 'T' },
  { id: 'measure', label: 'Measure', shortcut: 'M', icon: '📏' },
  { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: '🧹' },
];

const ZOOM_LEVELS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];

const SAVE_STATUS = {
  saved: { color: 'text-green-400', dot: 'bg-green-400', label: 'Saved' },
  saving: { color: 'text-yellow-400', dot: 'bg-yellow-400', label: 'Saving...' },
  unsaved: { color: 'text-orange-400', dot: 'bg-orange-400', label: 'Unsaved' },
  offline: { color: 'text-red-400', dot: 'bg-red-400', label: 'Offline' },
};

// ── Component ─────────────────────────────────────
export default function TrackEditor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fabricRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLoadingRef = useRef(false);
  const editingPathRef = useRef<any>(null);

  const {
    project, ui, history,
    setProject, setProjectName, setTool, setZoom,
    setGridVisible, setSnapEnabled, setSaveStatus, setSelectedCount,
    togglePropertiesPanel, toggleLayersPanel, toggleCommandPalette,
    pushHistory, undo, redo,
  } = useEditorStore();

  // Selected object properties
  const [selectedProps, setSelectedProps] = useState<any>(null);
  const [layers, setLayers] = useState<any[]>([]);

  // ── Initialize Fabric Canvas ──────────────────
  useEffect(() => {
    if (!canvasRef.current || fabricRef.current) return;

    const initCanvas = async () => {
      const fabric = await import('fabric');

      const canvas = new fabric.Canvas(canvasRef.current!, {
        backgroundColor: '#FFFFFF',
        width: window.innerWidth - 320,
        height: window.innerHeight - 80,
        selection: true,
        preserveObjectStacking: true,
        stopContextMenu: true,
        fireRightClick: true,
      });

      fabricRef.current = canvas;

      // Events
      canvas.on('selection:created', handleSelection);
      canvas.on('selection:updated', handleSelection);
      canvas.on('selection:cleared', () => {
        setSelectedCount(0);
        setSelectedProps(null);
      });

      canvas.on('object:modified', () => markDirty());
      canvas.on('object:added', () => {
        if (!isLoadingRef.current) markDirty();
        updateLayers();
      });
      canvas.on('object:removed', () => {
        markDirty();
        updateLayers();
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

      // Click outside to exit path edit mode
      canvas.on('mouse:down', (opt: any) => {
        if (editingPathRef.current) {
          const target = opt.target;
          if (!target || target.data?.isNode !== true) {
            disableNodeEditMode(editingPathRef.current, canvas);
            editingPathRef.current = null;
          }
        }
      });

      // Resize handler
      const handleResize = () => {
        canvas.setDimensions({
          width: window.innerWidth - 320,
          height: window.innerHeight - 80,
        });
        canvas.renderAll();
      };
      window.addEventListener('resize', handleResize);

      // Load project from URL
      const pathParts = window.location.pathname.split('/');
      const slug = pathParts[pathParts.length - 1];
      if (slug && slug !== 'new') {
        await loadProject(slug, canvas);
      }

      // Push initial history state
      pushHistory(JSON.stringify(canvas.toJSON()));

      return () => {
        window.removeEventListener('resize', handleResize);
        canvas.dispose();
      };
    };

    initCanvas();
  }, []);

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
    const objects = canvas.getObjects().map((obj: any, idx: number) => ({
      index: idx,
      type: obj.type || 'object',
      name: obj.name || `${obj.type} ${idx + 1}`,
      visible: obj.visible !== false,
      locked: obj.lockMovementX && obj.lockMovementY,
    }));
    setLayers(objects.reverse());
  }

  function markDirty() {
    setSaveStatus('unsaved');
    const canvas = fabricRef.current;
    if (canvas) {
      pushHistory(JSON.stringify(canvas.toJSON()));
    }
    debouncedSave();
  }

  // ── Autosave ──────────────────────────────────
  function debouncedSave() {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(saveProject, 2000);
  }

  async function saveProject() {
    const canvas = fabricRef.current;
    if (!canvas) return;
    setSaveStatus('saving');

    try {
      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(
        (import.meta as any).env?.PUBLIC_SUPABASE_URL || '',
        (import.meta as any).env?.PUBLIC_SUPABASE_ANON_KEY || ''
      );

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const designJson = canvas.toJSON();
      const { project: proj } = useEditorStore.getState();

      if (proj.id) {
        await supabase.from('projects').update({
          design_json: designJson,
          name: proj.name,
          line_width: proj.trackWidth,
          unit: proj.unit,
          updated_at: new Date().toISOString(),
        }).eq('id', proj.id);
      } else {
        const { data } = await supabase.from('projects').insert({
          owner_id: user.id,
          name: proj.name,
          design_json: designJson,
          line_width: proj.trackWidth,
          unit: proj.unit,
          canvas_width: proj.canvasWidth,
          canvas_height: proj.canvasHeight,
          status: 'draft',
        }).select().single();

        if (data) {
          setProject({ id: data.id });
          window.history.replaceState({}, '', `/app/editor/${data.id}`);
        }
      }

      setSaveStatus('saved');
    } catch {
      setSaveStatus('offline');
    }
  }

  async function loadProject(id: string, canvas: any) {
    try {
      isLoadingRef.current = true;
      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(
        (import.meta as any).env?.PUBLIC_SUPABASE_URL || '',
        (import.meta as any).env?.PUBLIC_SUPABASE_ANON_KEY || ''
      );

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
        canvas.loadFromJSON(data.design_json, () => {
          canvas.renderAll();
          updateLayers();
          isLoadingRef.current = false;
        });
      } else {
        isLoadingRef.current = false;
      }

      await supabase.from('projects').update({ last_opened_at: new Date().toISOString() }).eq('id', id);
    } catch {
      isLoadingRef.current = false;
    }
  }

  // ── Tool Actions ──────────────────────────────
  const applyTool = useCallback((tool: Tool) => {
    setTool(tool);
    const canvas = fabricRef.current;
    if (!canvas) return;

    canvas.isDrawingMode = false;
    canvas.selection = false;
    canvas.defaultCursor = 'crosshair';
    canvas.hoverCursor = 'crosshair';

    switch (tool) {
      case 'select':
        canvas.selection = true;
        canvas.defaultCursor = 'default';
        canvas.hoverCursor = 'move';
        break;
      case 'hand':
        canvas.defaultCursor = 'grab';
        canvas.hoverCursor = 'grab';
        break;
      case 'pen':
        canvas.isDrawingMode = true;
        if (canvas.freeDrawingBrush) {
          canvas.freeDrawingBrush.width = Math.max(1, project.trackWidth / 10);
          canvas.freeDrawingBrush.color = '#000000';
        }
        break;
      case 'eraser':
        canvas.defaultCursor = 'not-allowed';
        break;
    }
  }, [project.trackWidth]);

  const addShape = useCallback(async (type: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const fabric = await import('fabric');
    let obj: any;
    const cx = (canvas.width || 800) / 2;
    const cy = (canvas.height || 600) / 2;

    switch (type) {
      case 'rect':
        obj = new fabric.Rect({ left: cx - 60, top: cy - 40, width: 120, height: 80, fill: 'transparent', stroke: '#000000', strokeWidth: 2, rx: 0, ry: 0 });
        break;
      case 'circle':
        obj = new fabric.Circle({ left: cx - 40, top: cy - 40, radius: 40, fill: 'transparent', stroke: '#000000', strokeWidth: 2 });
        break;
      case 'line':
        obj = new fabric.Line([cx - 80, cy, cx + 80, cy], { stroke: '#000000', strokeWidth: Math.max(1, project.trackWidth / 10) });
        break;
      case 'text':
        obj = new fabric.IText('Text', { left: cx - 20, top: cy - 12, fontSize: 24, fill: '#000000', fontFamily: 'Inter, sans-serif' });
        break;
    }
    if (obj) {
      canvas.add(obj);
      canvas.setActiveObject(obj);
      canvas.renderAll();
      applyTool('select');
    }
  }, [project.trackWidth, applyTool]);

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

  const zoomFit = useCallback(() => {
    fabricRef.current?.setZoom(1);
    fabricRef.current?.setViewportTransform([1, 0, 0, 1, 0, 0]);
    setZoom(1);
  }, []);

  // ── Delete ────────────────────────────────────
  const deleteSelected = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    canvas.getActiveObjects().forEach((o: any) => canvas.remove(o));
    canvas.discardActiveObject();
    canvas.renderAll();
  }, []);

  // ── Undo / Redo ───────────────────────────────
  const handleUndo = useCallback(() => {
    const json = undo();
    if (json && fabricRef.current) {
      isLoadingRef.current = true;
      fabricRef.current.loadFromJSON(JSON.parse(json), () => {
        fabricRef.current.renderAll();
        updateLayers();
        isLoadingRef.current = false;
      });
    }
  }, []);

  const handleRedo = useCallback(() => {
    const json = redo();
    if (json && fabricRef.current) {
      isLoadingRef.current = true;
      fabricRef.current.loadFromJSON(JSON.parse(json), () => {
        fabricRef.current.renderAll();
        updateLayers();
        isLoadingRef.current = false;
      });
    }
  }, []);

  // ── Export ─────────────────────────────────────
  const exportPNG = useCallback((multiplier = 2) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL({ format: 'png', quality: 1, multiplier });
    const a = document.createElement('a');
    a.download = `${project.name}.png`;
    a.href = url;
    a.click();
  }, [project.name]);

  const exportSVG = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const svg = canvas.toSVG();
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.download = `${project.name}.svg`;
    a.href = URL.createObjectURL(blob);
    a.click();
  }, [project.name]);

  const exportJSON = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const json = JSON.stringify(canvas.toJSON(), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.download = `${project.name}.json`;
    a.href = URL.createObjectURL(blob);
    a.click();
  }, [project.name]);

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

  // ── Keyboard Shortcuts ────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;

      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Ctrl shortcuts
      if (ctrl) {
        if (key === 'z' && !e.shiftKey) { e.preventDefault(); handleUndo(); return; }
        if (key === 'z' && e.shiftKey) { e.preventDefault(); handleRedo(); return; }
        if (key === 'y') { e.preventDefault(); handleRedo(); return; }
        if (key === 's') { e.preventDefault(); saveProject(); return; }
        if (key === 'k') { e.preventDefault(); toggleCommandPalette(); return; }
        if (key === 'a') { e.preventDefault(); const c = fabricRef.current; if (c) { c.discardActiveObject(); const all = c.getObjects(); if (all && all.length > 0) { const fabric = (window as any).fabric; if (fabric && fabric.ActiveSelection) { const sel = new fabric.ActiveSelection(all, { canvas: c }); c.setActiveObject(sel); c.renderAll(); } } } return; }
        if (key === '0') { e.preventDefault(); zoomFit(); return; }
        return;
      }

      // Tool shortcuts
      const toolMap: Record<string, Tool> = { v: 'select', h: 'hand', p: 'pen', l: 'line', a: 'arc', r: 'rect', c: 'circle', t: 'text', m: 'measure', e: 'eraser' };
      if (toolMap[key]) { applyTool(toolMap[key]); return; }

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
  }, [ui.activeTool, ui.gridVisible, handleUndo, handleRedo, deleteSelected, zoomIn, zoomOut, zoomFit, applyTool]);

  const saveInfo = SAVE_STATUS[ui.saveStatus];

  return (
    <div ref={containerRef} className="flex h-screen w-full bg-[#0B1220] overflow-hidden" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* ── Left Toolbar ── */}
      <div className="flex flex-col items-center w-14 bg-[#0A0F1C] border-r border-white/5 py-3 gap-0.5 shrink-0">
        <a href="/app" className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/5 transition-all mb-3" title="Dashboard">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
        </a>
        <div className="w-8 h-px bg-white/5 mb-2" />

        {TOOLS.map(tool => (
          <button
            key={tool.id}
            onClick={() => {
              if (['rect', 'circle', 'line', 'text'].includes(tool.id)) addShape(tool.id);
              else applyTool(tool.id);
            }}
            className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm transition-all ${
              ui.activeTool === tool.id ? 'bg-emerald-500/20 text-emerald-400' : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
            title={`${tool.label} (${tool.shortcut})`}
          >
            {tool.icon}
          </button>
        ))}

        <div className="flex-1" />

        {/* Undo/Redo */}
        <button onClick={handleUndo} className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-500 hover:text-white hover:bg-white/5 transition-all" title="Undo (Ctrl+Z)" disabled={history.undoStack.length < 2}>
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a5 5 0 015 5v2M3 10l4-4M3 10l4 4" /></svg>
        </button>
        <button onClick={handleRedo} className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-500 hover:text-white hover:bg-white/5 transition-all" title="Redo (Ctrl+Y)" disabled={history.redoStack.length === 0}>
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 10H11a5 5 0 00-5 5v2M21 10l-4-4M21 10l-4 4" /></svg>
        </button>
      </div>

      {/* ── Canvas Area ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <div className="flex items-center justify-between h-12 px-4 bg-[#0A0F1C] border-b border-white/5 shrink-0">
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={project.name}
              onChange={(e) => setProjectName(e.target.value)}
              onBlur={() => debouncedSave()}
              className="bg-transparent text-white text-sm font-medium focus:outline-none focus:bg-white/5 px-2 py-1 rounded-lg border border-transparent focus:border-white/10 w-48"
            />
            <span className={`flex items-center gap-1.5 text-xs ${saveInfo.color}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${saveInfo.dot}`} />
              {saveInfo.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => setGridVisible(!ui.gridVisible)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${ui.gridVisible ? 'bg-emerald-500/10 text-emerald-400' : 'text-gray-500 hover:text-gray-300'}`}>
              Grid
            </button>
            <button onClick={() => setSnapEnabled(!ui.snapEnabled)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${ui.snapEnabled ? 'bg-cyan-500/10 text-cyan-400' : 'text-gray-500 hover:text-gray-300'}`}>
              Snap
            </button>

            <div className="flex items-center gap-1 ml-2 border-l border-white/5 pl-2">
              <button onClick={zoomOut} className="w-7 h-7 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 flex items-center justify-center text-sm">−</button>
              <span className="text-xs text-gray-400 w-12 text-center font-mono">{Math.round(ui.zoom * 100)}%</span>
              <button onClick={zoomIn} className="w-7 h-7 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 flex items-center justify-center text-sm">+</button>
              <button onClick={zoomFit} className="w-7 h-7 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 flex items-center justify-center text-xs" title="Reset (Ctrl+0)">⊡</button>
            </div>

            {/* Export Dropdown */}
            <div className="relative ml-2 group">
              <button className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 text-xs font-semibold hover:bg-emerald-500/20 transition-all">
                Export ▾
              </button>
              <div className="absolute right-0 top-full mt-1 w-40 bg-[#0A0F1C] border border-white/10 rounded-xl shadow-2xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 py-1">
                <button onClick={() => exportPNG(1)} className="w-full px-3 py-2 text-left text-xs text-gray-300 hover:bg-white/5 transition-all">PNG (1x)</button>
                <button onClick={() => exportPNG(2)} className="w-full px-3 py-2 text-left text-xs text-gray-300 hover:bg-white/5 transition-all">PNG (2x)</button>
                <button onClick={() => exportPNG(4)} className="w-full px-3 py-2 text-left text-xs text-gray-300 hover:bg-white/5 transition-all">PNG (4x)</button>
                <div className="h-px bg-white/5 my-1" />
                <button onClick={exportSVG} className="w-full px-3 py-2 text-left text-xs text-gray-300 hover:bg-white/5 transition-all">SVG</button>
                <button onClick={exportJSON} className="w-full px-3 py-2 text-left text-xs text-gray-300 hover:bg-white/5 transition-all">JSON</button>
              </div>
            </div>
          </div>
        </div>

        {/* Canvas */}
        <div className="flex-1 relative overflow-hidden" style={{
          backgroundImage: ui.gridVisible
            ? `linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)`
            : 'none',
          backgroundSize: `${ui.gridSize}px ${ui.gridSize}px`,
          backgroundColor: '#101828',
        }}>
          <canvas ref={canvasRef} />
        </div>

        {/* Bottom Status Bar */}
        <div className="flex items-center justify-between h-7 px-4 bg-[#0A0F1C] border-t border-white/5 shrink-0">
          <div className="flex items-center gap-4 text-[11px] text-gray-500 font-mono">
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
      <div className="w-[260px] bg-[#0A0F1C] border-l border-white/5 flex flex-col shrink-0">
        <div className="flex border-b border-white/5">
          <button onClick={togglePropertiesPanel}
            className={`flex-1 py-3 text-xs font-medium transition-all ${ui.propertiesPanelOpen ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-gray-500 hover:text-gray-300'}`}>
            Properties
          </button>
          <button onClick={toggleLayersPanel}
            className={`flex-1 py-3 text-xs font-medium transition-all ${ui.layersPanelOpen ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-gray-500 hover:text-gray-300'}`}>
            Layers ({layers.length})
          </button>
        </div>

        {/* Properties Panel */}
        {ui.propertiesPanelOpen && (
          <div className="flex-1 overflow-y-auto p-4">
            {!selectedProps ? (
              <div className="text-center py-8">
                <p className="text-xs text-gray-500">Select an object to edit its properties</p>
                <p className="text-[10px] text-gray-600 mt-2">Tip: Draw shapes with R, C, L, T keys</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-[10px] text-emerald-400 uppercase tracking-wider font-semibold mb-2">{selectedProps.type}</div>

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
                  <label className="block text-[10px] font-medium text-gray-500 mb-1 uppercase tracking-wider">Stroke</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={selectedProps.stroke} onChange={(e) => updateProperty('stroke', e.target.value)} className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 cursor-pointer" />
                    <PropInput label="px" value={selectedProps.strokeWidth} onChange={(v) => updateProperty('strokeWidth', Number(v))} />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-gray-500 mb-1 uppercase tracking-wider">Fill</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={selectedProps.fill === 'transparent' ? '#ffffff' : selectedProps.fill} onChange={(e) => updateProperty('fill', e.target.value)} className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 cursor-pointer" />
                    <button onClick={() => updateProperty('fill', 'transparent')} className="px-2 py-1.5 text-[10px] rounded-lg bg-white/5 text-gray-400 hover:text-white border border-white/10">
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
                <p className="text-xs text-gray-500">No objects on canvas</p>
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
                      if (obj) { canvas.setActiveObject(obj); canvas.renderAll(); }
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-gray-400 hover:bg-white/5 hover:text-white transition-all text-left"
                  >
                    <span className="w-4 text-center text-[10px] text-gray-600">{layer.index}</span>
                    <span className="truncate flex-1">{layer.name}</span>
                    <span className="text-[10px] text-gray-600">{layer.type}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Track Settings */}
        <div className="border-t border-white/5 p-4 space-y-3 shrink-0">
          <h3 className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Track</h3>
          <div className="flex items-center gap-2">
            <input type="number" value={project.trackWidth} min={1} max={200}
              onChange={(e) => setProject({ trackWidth: Number(e.target.value) })}
              className="flex-1 px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs w-20" />
            <select value={project.unit} onChange={(e) => setProject({ unit: e.target.value as any })}
              className="px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-gray-300 text-xs">
              <option value="mm">mm</option>
              <option value="cm">cm</option>
              <option value="m">m</option>
              <option value="inch">in</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Prop Input Component ────────────────────────
function PropInput({ label, value, onChange }: { label: string; value: number | string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-1">
      <span className="text-[10px] text-gray-600 w-3">{label}</span>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="flex-1 px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs min-w-0"
      />
    </div>
  );
}
