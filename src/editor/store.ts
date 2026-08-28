/**
 * EditorStore — Zustand state management for the track editor
 *
 * Manages: canvas state, tools, history (undo/redo), project data,
 *          zoom, grid, selection, and save status
 */
import { create } from 'zustand';

export type Tool = 'select' | 'hand' | 'pen' | 'line' | 'arc' | 'rect' | 'circle' | 'text' | 'measure' | 'eraser';
/** 'signed-out' = there is no session to save into; work is kept locally instead. */
export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'offline' | 'signed-out';
export type Unit = 'mm' | 'cm' | 'm' | 'inch';

export interface EditorProject {
  id: string | null;
  name: string;
  trackWidth: number;
  unit: Unit;
  canvasWidth: number;
  canvasHeight: number;
  scale: string;
}

export interface EditorUIState {
  activeTool: Tool;
  zoom: number;
  gridVisible: boolean;
  gridSize: number;
  snapEnabled: boolean;
  saveStatus: SaveStatus;
  selectedCount: number;
  propertiesPanelOpen: boolean;
  layersPanelOpen: boolean;
  commandPaletteOpen: boolean;
}

export interface HistoryState {
  undoStack: string[];
  redoStack: string[];
  maxHistory: number;
}

interface EditorStore {
  project: EditorProject;
  ui: EditorUIState;
  history: HistoryState;

  // Project actions
  setProject: (project: Partial<EditorProject>) => void;
  setProjectName: (name: string) => void;

  // UI actions
  setTool: (tool: Tool) => void;
  setZoom: (zoom: number) => void;
  setGridVisible: (visible: boolean) => void;
  setSnapEnabled: (enabled: boolean) => void;
  setSaveStatus: (status: SaveStatus) => void;
  setSelectedCount: (count: number) => void;
  togglePropertiesPanel: () => void;
  toggleLayersPanel: () => void;
  toggleCommandPalette: () => void;
  setCommandPaletteOpen: (open: boolean) => void;

  // History actions
  pushHistory: (json: string) => void;
  undo: () => string | null;
  redo: () => string | null;
  clearHistory: () => void;
}

export const useEditorStore = create<EditorStore>((set, get) => ({
  project: {
    id: null,
    name: 'Untitled Track',
    trackWidth: 20,
    unit: 'mm',
    canvasWidth: 6000,
    canvasHeight: 6000,
    scale: '1:1',
  },

  ui: {
    activeTool: 'select',
    zoom: 1,
    gridVisible: true,
    gridSize: 50,
    snapEnabled: true,
    saveStatus: 'saved',
    selectedCount: 0,
    propertiesPanelOpen: true,
    layersPanelOpen: false,
    commandPaletteOpen: false,
  },

  history: {
    undoStack: [],
    redoStack: [],
    maxHistory: 50,
  },

  // Project actions
  setProject: (partial) => set((s) => ({ project: { ...s.project, ...partial } })),
  setProjectName: (name) => set((s) => ({ project: { ...s.project, name }, ui: { ...s.ui, saveStatus: 'unsaved' } })),

  // UI actions
  setTool: (tool) => set((s) => ({ ui: { ...s.ui, activeTool: tool } })),
  setZoom: (zoom) => set((s) => ({ ui: { ...s.ui, zoom: Math.max(0.1, Math.min(8, zoom)) } })),
  setGridVisible: (visible) => set((s) => ({ ui: { ...s.ui, gridVisible: visible } })),
  setSnapEnabled: (enabled) => set((s) => ({ ui: { ...s.ui, snapEnabled: enabled } })),
  setSaveStatus: (status) => set((s) => ({ ui: { ...s.ui, saveStatus: status } })),
  setSelectedCount: (count) => set((s) => ({ ui: { ...s.ui, selectedCount: count } })),
  togglePropertiesPanel: () => set((s) => ({
    ui: { ...s.ui, propertiesPanelOpen: !s.ui.propertiesPanelOpen, layersPanelOpen: false },
  })),
  toggleLayersPanel: () => set((s) => ({
    ui: { ...s.ui, layersPanelOpen: !s.ui.layersPanelOpen, propertiesPanelOpen: false },
  })),
  toggleCommandPalette: () => set((s) => ({
    ui: { ...s.ui, commandPaletteOpen: !s.ui.commandPaletteOpen },
  })),
  setCommandPaletteOpen: (open) => set((s) => ({
    ui: { ...s.ui, commandPaletteOpen: open },
  })),

  // History actions
  pushHistory: (json) => set((s) => {
    const stack = [...s.history.undoStack, json];
    if (stack.length > s.history.maxHistory) stack.shift();
    return { history: { ...s.history, undoStack: stack, redoStack: [] } };
  }),

  undo: () => {
    const { undoStack, redoStack } = get().history;
    if (undoStack.length < 2) return null;
    const current = undoStack[undoStack.length - 1];
    const previous = undoStack[undoStack.length - 2];
    set((s) => ({
      history: {
        ...s.history,
        undoStack: undoStack.slice(0, -1),
        redoStack: [...redoStack, current],
      },
      ui: { ...s.ui, saveStatus: 'unsaved' },
    }));
    return previous;
  },

  redo: () => {
    const { undoStack, redoStack } = get().history;
    if (redoStack.length === 0) return null;
    const next = redoStack[redoStack.length - 1];
    set((s) => ({
      history: {
        ...s.history,
        undoStack: [...undoStack, next],
        redoStack: redoStack.slice(0, -1),
      },
      ui: { ...s.ui, saveStatus: 'unsaved' },
    }));
    return next;
  },

  clearHistory: () => set((s) => ({
    history: { ...s.history, undoStack: [], redoStack: [] },
  })),
}));
