/**
 * TrackComponentsPanel — Draggable track elements sidebar for the editor
 * Provides pre-built robotics track elements that can be added to canvas
 */
import React, { useState, useCallback } from 'react';
import {
  createStraight, createArc, createSCurve, createUTurn,
  createJunction, createStartFinish, createCheckpoint, createGap, createBridge,
} from './components';

interface ComponentDef {
  id: string;
  name: string;
  icon: string;
  category: string;
  description: string;
  factory: (canvas: any, x: number, y: number) => Promise<any>;
}

const TRACK_COMPONENTS: ComponentDef[] = [
  // Path segments
  { id: 'straight', name: 'Straight', icon: '━', category: 'Paths',
    description: 'Straight track segment',
    factory: (c, x, y) => createStraight(x, y, 200, 0, { trackWidth: 20 }) },
  { id: 'straight-v', name: 'Vertical', icon: '┃', category: 'Paths',
    description: 'Vertical track segment',
    factory: (c, x, y) => createStraight(x, y, 200, 90, { trackWidth: 20 }) },
  { id: 'arc-90', name: '90° Arc', icon: '⌐', category: 'Paths',
    description: '90-degree curved section',
    factory: (c, x, y) => createArc(x + 100, y + 100, 100, 180, 270, { trackWidth: 20 }) },
  { id: 'arc-180', name: '180° Arc', icon: '⌒', category: 'Paths',
    description: 'Half-circle curve (U-turn)',
    factory: (c, x, y) => createUTurn(x, y, 80, 'right', { trackWidth: 20 }) },
  { id: 's-curve', name: 'S-Curve', icon: '∿', category: 'Paths',
    description: 'Smooth S-shaped section',
    factory: (c, x, y) => createSCurve(x, y, 100, 150, { trackWidth: 20 }) },

  // Junctions
  { id: 'junction-t', name: 'T-Junction', icon: '⊤', category: 'Junctions',
    description: 'T-shaped intersection',
    factory: (c, x, y) => createJunction(x + 60, y + 60, 120, 't', { trackWidth: 20 }) },
  { id: 'junction-y', name: 'Y-Junction', icon: '⋎', category: 'Junctions',
    description: 'Y-shaped fork',
    factory: (c, x, y) => createJunction(x + 60, y + 60, 120, 'y', { trackWidth: 20 }) },
  { id: 'junction-x', name: 'Crossing', icon: '✚', category: 'Junctions',
    description: 'Four-way crossing',
    factory: (c, x, y) => createJunction(x + 60, y + 60, 120, 'x', { trackWidth: 20 }) },

  // Markers
  { id: 'start', name: 'Start Zone', icon: '▶', category: 'Markers',
    description: 'Starting position marker',
    factory: (c, x, y) => createStartFinish(x, y, 100, 60, 'start') },
  { id: 'finish', name: 'Finish Zone', icon: '🏁', category: 'Markers',
    description: 'Finish line marker',
    factory: (c, x, y) => createStartFinish(x, y, 100, 60, 'finish') },
  { id: 'checkpoint', name: 'Checkpoint', icon: '⚑', category: 'Markers',
    description: 'Mid-track checkpoint',
    factory: (c, x, y) => createCheckpoint(x, y, 60, 'CP1') },

  // Obstacles
  { id: 'gap', name: 'Gap', icon: '⫻', category: 'Obstacles',
    description: 'Track gap section',
    factory: (c, x, y) => createGap(x, y, 40) },
  { id: 'bridge', name: 'Bridge / Overpass', icon: '🌉', category: 'Obstacles',
    description: 'Overpass bridge section',
    factory: (c, x, y) => createBridge(x, y, c) },
];

const CATEGORIES = ['Paths', 'Junctions', 'Markers', 'Obstacles'];

interface Props {
  canvasRef: React.RefObject<any>;
  onComponentAdded?: () => void;
}

export default function TrackComponentsPanel({ canvasRef, onComponentAdded }: Props) {
  const [activeCategory, setActiveCategory] = useState('Paths');
  const [search, setSearch] = useState('');

  const addComponent = useCallback(async (comp: ComponentDef) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const cx = (canvas.width || 800) / 2;
    const cy = (canvas.height || 600) / 2;

    const obj = await comp.factory(canvas, cx - 60, cy - 60);
    if (obj) {
      canvas.add(obj);
      canvas.setActiveObject(obj);
      canvas.renderAll();
      onComponentAdded?.();
    }
  }, [canvasRef, onComponentAdded]);

  const filtered = TRACK_COMPONENTS.filter(c => {
    if (search) return c.name.toLowerCase().includes(search.toLowerCase());
    return c.category === activeCategory;
  });

  return (
    <div className="flex flex-col h-full">
      {/* Search */}
      <div className="p-3 border-b border-gray-200 dark:border-white/5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search components..."
          className="w-full px-3 py-2 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs placeholder-gray-500 focus:border-emerald-500/30 outline-none"
        />
      </div>

      {/* Category Tabs */}
      {!search && (
        <div className="flex gap-0.5 px-2 py-2 border-b border-gray-200 dark:border-white/5 overflow-x-auto">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-medium transition-all shrink-0 ${
                activeCategory === cat
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'text-gray-500 hover:text-gray-300 hover:bg-gray-900/5 dark:hover:bg-white/5'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Components Grid */}
      <div className="flex-1 overflow-y-auto p-2">
        <div className="grid grid-cols-2 gap-1.5">
          {filtered.map(comp => (
            <button
              key={comp.id}
              onClick={() => addComponent(comp)}
              className="flex flex-col items-center gap-1 p-3 rounded-xl border border-gray-200 dark:border-white/5 bg-white/[0.01] hover:bg-gray-900/[0.04] dark:hover:bg-white/[0.04] hover:border-emerald-500/20 transition-all group"
              title={comp.description}
            >
              <span className="text-lg group-hover:scale-110 transition-transform">{comp.icon}</span>
              <span className="text-[10px] text-gray-600 dark:text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white transition-colors">{comp.name}</span>
            </button>
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="text-center py-6">
            <p className="text-[10px] text-gray-600">No components found</p>
          </div>
        )}
      </div>
    </div>
  );
}
