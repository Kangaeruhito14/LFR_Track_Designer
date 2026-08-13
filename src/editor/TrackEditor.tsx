/**
 * TrackEditor — The core React canvas editor using Fabric.js
 *
 * This is the main editor component that provides:
 * - Fabric.js canvas for drawing and manipulating track objects
 * - Toolbar with drawing tools (Select, Pen, Line, Arc, etc.)
 * - Properties panel for selected object editing
 * - Layers panel
 * - Zoom, pan, grid, and snapping
 * - Keyboard shortcuts
 * - Autosave to Supabase
 */
import React, { useEffect, useRef, useState, useCallback } from 'react';

// ── Types ─────────────────────────────────────────
type Tool = 'select' | 'hand' | 'pen' | 'line' | 'arc' | 'rect' | 'circle' | 'text' | 'measure' | 'eraser';

interface EditorState {
  projectId: string | null;
  projectName: string;
  activeTool: Tool;
  zoom: number;
  gridVisible: boolean;
  gridSize: number;
  snapEnabled: boolean;
  saveStatus: 'saved' | 'saving' | 'unsaved' | 'offline';
  trackWidth: number;
  unit: 'mm' | 'cm' | 'm' | 'inch';
  canvasWidth: number;
  canvasHeight: number;
}

// ── Constants ─────────────────────────────────────
const TOOLS: { id: Tool; label: string; shortcut: string; icon: string }[] = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: '↖' },
  { id: 'hand', label: 'Hand', shortcut: 'H', icon: '✋' },
  { id: 'pen', label: 'Pen', shortcut: 'P', icon: '✏️' },
  { id: 'line', label: 'Line', shortcut: 'L', icon: '━' },
  { id: 'arc', label: 'Arc', shortcut: 'A', icon: '⌒' },
  { id: 'rect', label: 'Rectangle', shortcut: 'R', icon: '▭' },
  { id: 'circle', label: 'Circle', shortcut: 'C', icon: '○' },
  { id: 'text', label: 'Text', shortcut: 'T', icon: 'T' },
  { id: 'measure', label: 'Measure', shortcut: 'M', icon: '📏' },
  { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: '🧹' },
];

const ZOOM_LEVELS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8];

// ── Component ─────────────────────────────────────
export default function TrackEditor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fabricRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [state, setState] = useState<EditorState>({
    projectId: null,
    projectName: 'Untitled Track',
    activeTool: 'select',
    zoom: 1,
    gridVisible: true,
    gridSize: 50,
    snapEnabled: true,
    saveStatus: 'saved',
    trackWidth: 20,
    unit: 'mm',
    canvasWidth: 6000,
    canvasHeight: 6000,
  });

  const [selectedCount, setSelectedCount] = useState(0);
  const [propertiesPanelOpen, setPropertiesPanelOpen] = useState(true);
  const [layersPanelOpen, setLayersPanelOpen] = useState(false);

  // ── Initialize Fabric Canvas ──────────────────
  useEffect(() => {
    if (!canvasRef.current) return;

    const initCanvas = async () => {
      const fabric = await import('fabric');

      const canvas = new fabric.Canvas(canvasRef.current!, {
        backgroundColor: '#FFFFFF',
        width: window.innerWidth - 320,
        height: window.innerHeight,
        selection: true,
        preserveObjectStacking: true,
      });

      fabricRef.current = canvas;

      // Draw grid
      drawGrid(canvas, state.gridSize);

      // Selection events
      canvas.on('selection:created', () => setSelectedCount(canvas.getActiveObjects().length));
      canvas.on('selection:updated', () => setSelectedCount(canvas.getActiveObjects().length));
      canvas.on('selection:cleared', () => setSelectedCount(0));

      // Object modified → mark unsaved
      canvas.on('object:modified', () => {
        setState(s => ({ ...s, saveStatus: 'unsaved' }));
        debouncedSave();
      });

      // Handle resize
      const handleResize = () => {
        canvas.setDimensions({
          width: window.innerWidth - 320,
          height: window.innerHeight,
        });
        canvas.renderAll();
      };
      window.addEventListener('resize', handleResize);

      // Parse project ID from URL
      const pathParts = window.location.pathname.split('/');
      const id = pathParts[pathParts.length - 1];
      if (id && id !== 'new') {
        loadProject(id, canvas);
      } else {
        setState(s => ({ ...s, projectId: null }));
      }

      return () => {
        window.removeEventListener('resize', handleResize);
        canvas.dispose();
      };
    };

    initCanvas();
  }, []);

  // ── Grid Drawing ──────────────────────────────
  function drawGrid(canvas: any, gridSize: number) {
    const width = 6000;
    const height = 6000;
    const lines: any[] = [];

    const fabric = (window as any).__fabric;
    // We'll use simple lines approach
    for (let i = 0; i <= width; i += gridSize) {
      const isMajor = i % (gridSize * 5) === 0;
      // Will add grid via canvas background pattern instead
    }

    // Use CSS background for grid (more performant)
  }

  // ── Load Project ──────────────────────────────
  async function loadProject(id: string, canvas: any) {
    try {
      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(
        import.meta.env.PUBLIC_SUPABASE_URL || '',
        import.meta.env.PUBLIC_SUPABASE_ANON_KEY || ''
      );

      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('id', id)
        .single();

      if (error || !data) {
        console.error('Failed to load project:', error);
        return;
      }

      setState(s => ({
        ...s,
        projectId: data.id,
        projectName: data.name,
        trackWidth: data.line_width || 20,
        unit: data.unit || 'mm',
        canvasWidth: data.canvas_width || 6000,
        canvasHeight: data.canvas_height || 6000,
      }));

      // Load design JSON into canvas
      if (data.design_json && Object.keys(data.design_json).length > 0) {
        canvas.loadFromJSON(data.design_json, () => {
          canvas.renderAll();
        });
      }

      // Update last_opened_at
      await supabase
        .from('projects')
        .update({ last_opened_at: new Date().toISOString() })
        .eq('id', id);

    } catch (err) {
      console.error('Error loading project:', err);
    }
  }

  // ── Autosave ──────────────────────────────────
  function debouncedSave() {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => saveProject(), 2000);
  }

  async function saveProject() {
    if (!fabricRef.current) return;
    setState(s => ({ ...s, saveStatus: 'saving' }));

    try {
      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(
        import.meta.env.PUBLIC_SUPABASE_URL || '',
        import.meta.env.PUBLIC_SUPABASE_ANON_KEY || ''
      );

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const designJson = fabricRef.current.toJSON();

      if (state.projectId) {
        // Update existing
        await supabase.from('projects').update({
          design_json: designJson,
          name: state.projectName,
          line_width: state.trackWidth,
          unit: state.unit,
        }).eq('id', state.projectId);
      } else {
        // Create new
        const { data, error } = await supabase.from('projects').insert({
          owner_id: user.id,
          name: state.projectName,
          design_json: designJson,
          line_width: state.trackWidth,
          unit: state.unit,
          canvas_width: state.canvasWidth,
          canvas_height: state.canvasHeight,
          status: 'draft',
        }).select().single();

        if (data) {
          setState(s => ({ ...s, projectId: data.id }));
          // Update URL without reload
          window.history.replaceState({}, '', `/app/editor/${data.id}`);
        }
      }

      setState(s => ({ ...s, saveStatus: 'saved' }));
    } catch (err) {
      console.error('Save failed:', err);
      setState(s => ({ ...s, saveStatus: 'offline' }));
    }
  }

  // ── Tool Actions ──────────────────────────────
  const setTool = useCallback((tool: Tool) => {
    setState(s => ({ ...s, activeTool: tool }));
    const canvas = fabricRef.current;
    if (!canvas) return;

    switch (tool) {
      case 'select':
        canvas.isDrawingMode = false;
        canvas.selection = true;
        canvas.defaultCursor = 'default';
        break;
      case 'hand':
        canvas.isDrawingMode = false;
        canvas.selection = false;
        canvas.defaultCursor = 'grab';
        break;
      case 'pen':
        canvas.isDrawingMode = true;
        canvas.freeDrawingBrush.width = state.trackWidth / 10;
        canvas.freeDrawingBrush.color = '#000000';
        break;
      default:
        canvas.isDrawingMode = false;
        canvas.selection = false;
        canvas.defaultCursor = 'crosshair';
    }
  }, [state.trackWidth]);

  // ── Add Shape ─────────────────────────────────
  const addShape = useCallback(async (type: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;

    const fabric = await import('fabric');
    let obj: any;
    const center = canvas.getVpCenter?.() || { x: 300, y: 300 };

    switch (type) {
      case 'rect':
        obj = new fabric.Rect({ left: center.x - 50, top: center.y - 30, width: 100, height: 60, fill: 'transparent', stroke: '#000000', strokeWidth: 2 });
        break;
      case 'circle':
        obj = new fabric.Circle({ left: center.x - 30, top: center.y - 30, radius: 30, fill: 'transparent', stroke: '#000000', strokeWidth: 2 });
        break;
      case 'line':
        obj = new fabric.Line([center.x - 50, center.y, center.x + 50, center.y], { stroke: '#000000', strokeWidth: state.trackWidth / 10 });
        break;
      case 'text':
        obj = new fabric.IText('Text', { left: center.x, top: center.y, fontSize: 20, fill: '#000000', fontFamily: 'Inter' });
        break;
    }

    if (obj) {
      canvas.add(obj);
      canvas.setActiveObject(obj);
      canvas.renderAll();
      setState(s => ({ ...s, saveStatus: 'unsaved' }));
      debouncedSave();
    }
  }, [state.trackWidth]);

  // ── Zoom ──────────────────────────────────────
  const handleZoom = useCallback((direction: 'in' | 'out' | 'fit') => {
    const canvas = fabricRef.current;
    if (!canvas) return;

    let newZoom = state.zoom;
    if (direction === 'in') {
      const idx = ZOOM_LEVELS.findIndex(z => z > newZoom);
      newZoom = idx >= 0 ? ZOOM_LEVELS[idx] : ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
    } else if (direction === 'out') {
      const idx = ZOOM_LEVELS.findLastIndex(z => z < newZoom);
      newZoom = idx >= 0 ? ZOOM_LEVELS[idx] : ZOOM_LEVELS[0];
    } else {
      newZoom = 1;
    }

    canvas.setZoom(newZoom);
    canvas.renderAll();
    setState(s => ({ ...s, zoom: newZoom }));
  }, [state.zoom]);

  // ── Delete ────────────────────────────────────
  const deleteSelected = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const activeObjects = canvas.getActiveObjects();
    activeObjects.forEach((obj: any) => canvas.remove(obj));
    canvas.discardActiveObject();
    canvas.renderAll();
    setState(s => ({ ...s, saveStatus: 'unsaved' }));
    debouncedSave();
  }, []);

  // ── Keyboard Shortcuts ────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      // Tool shortcuts
      if (!e.ctrlKey && !e.metaKey) {
        const toolMap: Record<string, Tool> = { v: 'select', h: 'hand', p: 'pen', l: 'line', a: 'arc', r: 'rect', c: 'circle', t: 'text', m: 'measure', e: 'eraser' };
        const tool = toolMap[e.key.toLowerCase()];
        if (tool) { setTool(tool); return; }
      }

      // Ctrl+Z = Undo (placeholder)
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        // TODO: undo system
      }

      // Ctrl+S = Save
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveProject();
      }

      // Delete / Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!(e.target instanceof HTMLInputElement)) {
          deleteSelected();
        }
      }

      // G = Toggle grid
      if (e.key === 'g' && !e.ctrlKey) {
        setState(s => ({ ...s, gridVisible: !s.gridVisible }));
      }

      // +/- = Zoom
      if (e.key === '+' || e.key === '=') handleZoom('in');
      if (e.key === '-') handleZoom('out');
      if (e.key === '0' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); handleZoom('fit'); }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setTool, deleteSelected, handleZoom]);

  // ── Save Status Indicator Colors ──────────────
  const saveStatusConfig = {
    saved: { color: 'text-green-400', bg: 'bg-green-400', label: 'Saved' },
    saving: { color: 'text-yellow-400', bg: 'bg-yellow-400', label: 'Saving...' },
    unsaved: { color: 'text-orange-400', bg: 'bg-orange-400', label: 'Unsaved' },
    offline: { color: 'text-red-400', bg: 'bg-red-400', label: 'Offline' },
  };

  const saveInfo = saveStatusConfig[state.saveStatus];

  return (
    <div ref={containerRef} className="flex h-screen w-full bg-[#0B1220] overflow-hidden">
      {/* ── Left Toolbar ── */}
      <div className="flex flex-col items-center w-14 bg-[#0A0F1C] border-r border-white/5 py-3 gap-1 shrink-0">
        {/* Back button */}
        <a href="/app" className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/5 transition-all mb-2" title="Back to Dashboard">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
        </a>

        <div className="w-8 h-px bg-white/5 mb-1"></div>

        {/* Tools */}
        {TOOLS.map(tool => (
          <button
            key={tool.id}
            onClick={() => tool.id === 'rect' || tool.id === 'circle' || tool.id === 'line' || tool.id === 'text'
              ? addShape(tool.id)
              : setTool(tool.id)
            }
            className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm transition-all ${
              state.activeTool === tool.id
                ? 'bg-primary/20 text-primary'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
            title={`${tool.label} (${tool.shortcut})`}
          >
            {tool.icon}
          </button>
        ))}
      </div>

      {/* ── Canvas Area ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <div className="flex items-center justify-between h-12 px-4 bg-[#0A0F1C] border-b border-white/5 shrink-0">
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={state.projectName}
              onChange={(e) => {
                setState(s => ({ ...s, projectName: e.target.value, saveStatus: 'unsaved' }));
                debouncedSave();
              }}
              className="bg-transparent text-white text-sm font-medium focus:outline-none focus:bg-white/5 px-2 py-1 rounded-lg border border-transparent focus:border-white/10 w-48"
            />
            <span className={`flex items-center gap-1.5 text-xs ${saveInfo.color}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${saveInfo.bg}`}></span>
              {saveInfo.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Grid Toggle */}
            <button
              onClick={() => setState(s => ({ ...s, gridVisible: !s.gridVisible }))}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                state.gridVisible ? 'bg-primary/10 text-primary' : 'text-gray-500 hover:text-gray-300'
              }`}
              title="Toggle Grid (G)"
            >
              Grid
            </button>

            {/* Snap Toggle */}
            <button
              onClick={() => setState(s => ({ ...s, snapEnabled: !s.snapEnabled }))}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                state.snapEnabled ? 'bg-secondary/10 text-secondary' : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              Snap
            </button>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1 ml-2 border-l border-white/5 pl-2">
              <button onClick={() => handleZoom('out')} className="w-7 h-7 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 flex items-center justify-center text-sm">−</button>
              <span className="text-xs text-gray-400 w-12 text-center font-mono">{Math.round(state.zoom * 100)}%</span>
              <button onClick={() => handleZoom('in')} className="w-7 h-7 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 flex items-center justify-center text-sm">+</button>
              <button onClick={() => handleZoom('fit')} className="w-7 h-7 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 flex items-center justify-center text-xs" title="Reset Zoom">⊡</button>
            </div>

            {/* Export Button */}
            <button
              onClick={() => {
                const canvas = fabricRef.current;
                if (!canvas) return;
                const dataUrl = canvas.toDataURL({ format: 'png', quality: 1, multiplier: 2 });
                const link = document.createElement('a');
                link.download = `${state.projectName}.png`;
                link.href = dataUrl;
                link.click();
              }}
              className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-all ml-2"
            >
              Export PNG
            </button>
          </div>
        </div>

        {/* Canvas */}
        <div className="flex-1 relative overflow-hidden" style={{
          backgroundImage: state.gridVisible
            ? `radial-gradient(circle, rgba(255,255,255,0.05) 1px, transparent 1px)`
            : 'none',
          backgroundSize: `${state.gridSize}px ${state.gridSize}px`,
        }}>
          <canvas ref={canvasRef} />
        </div>

        {/* Bottom Status Bar */}
        <div className="flex items-center justify-between h-8 px-4 bg-[#0A0F1C] border-t border-white/5 shrink-0">
          <div className="flex items-center gap-4 text-xs text-gray-500 font-mono">
            <span>Unit: {state.unit}</span>
            <span>Width: {state.trackWidth}{state.unit}</span>
            <span>Canvas: {state.canvasWidth}×{state.canvasHeight}</span>
          </div>
          <div className="flex items-center gap-4 text-xs text-gray-500 font-mono">
            <span>{selectedCount > 0 ? `${selectedCount} selected` : 'No selection'}</span>
            <span>Zoom: {Math.round(state.zoom * 100)}%</span>
          </div>
        </div>
      </div>

      {/* ── Right Panel ── */}
      <div className="w-[260px] bg-[#0A0F1C] border-l border-white/5 flex flex-col shrink-0">
        {/* Panel Tabs */}
        <div className="flex border-b border-white/5">
          <button
            onClick={() => { setPropertiesPanelOpen(true); setLayersPanelOpen(false); }}
            className={`flex-1 py-3 text-xs font-medium transition-all ${propertiesPanelOpen ? 'text-primary border-b-2 border-primary' : 'text-gray-500 hover:text-gray-300'}`}
          >
            Properties
          </button>
          <button
            onClick={() => { setLayersPanelOpen(true); setPropertiesPanelOpen(false); }}
            className={`flex-1 py-3 text-xs font-medium transition-all ${layersPanelOpen ? 'text-primary border-b-2 border-primary' : 'text-gray-500 hover:text-gray-300'}`}
          >
            Layers
          </button>
        </div>

        {/* Properties Panel */}
        {propertiesPanelOpen && (
          <div className="flex-1 overflow-y-auto p-4">
            {selectedCount === 0 ? (
              <div className="text-center py-8">
                <p className="text-sm text-gray-500">Select an object to edit its properties</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Position</label>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-gray-600">X</span>
                      <input type="number" className="w-full px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs" />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-gray-600">Y</span>
                      <input type="number" className="w-full px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs" />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Size</label>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-gray-600">W</span>
                      <input type="number" className="w-full px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs" />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-gray-600">H</span>
                      <input type="number" className="w-full px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs" />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Rotation</label>
                  <input type="number" className="w-full px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs" suffix="°" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Stroke</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="color" defaultValue="#000000" className="w-full h-8 rounded-lg bg-white/5 border border-white/10 cursor-pointer" />
                    <input type="number" defaultValue={2} className="w-full px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs" />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Layers Panel */}
        {layersPanelOpen && (
          <div className="flex-1 overflow-y-auto p-4">
            <div className="text-center py-8">
              <p className="text-sm text-gray-500">Layer management</p>
              <p className="text-xs text-gray-600 mt-1">Objects appear here as you create them</p>
            </div>
          </div>
        )}

        {/* Track Settings (always visible at bottom) */}
        <div className="border-t border-white/5 p-4 space-y-3">
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Track Settings</h3>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Track Width</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={state.trackWidth}
                onChange={(e) => setState(s => ({ ...s, trackWidth: Number(e.target.value) }))}
                className="flex-1 px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs"
                min={1}
                max={100}
              />
              <span className="text-xs text-gray-500">{state.unit}</span>
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Units</label>
            <select
              value={state.unit}
              onChange={(e) => setState(s => ({ ...s, unit: e.target.value as any }))}
              className="w-full px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-gray-300 text-xs"
            >
              <option value="mm">mm</option>
              <option value="cm">cm</option>
              <option value="m">m</option>
              <option value="inch">inch</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
