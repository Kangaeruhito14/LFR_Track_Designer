/**
 * CommandPalette — Ctrl+K searchable command list for the editor
 */
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { SHORTCUTS } from './shortcuts';
import type { Tool } from './store';

interface Command {
  id: string;
  label: string;
  shortcut?: string;
  category: string;
  action: () => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onToolChange: (tool: Tool) => void;
  onAction: (action: string) => void;
}

export default function CommandPalette({ open, onClose, onToolChange, onAction }: Props) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const commands: Command[] = useMemo(() => [
    // Tools
    { id: 'select', label: 'Select Tool', shortcut: 'V', category: 'Tools', action: () => onToolChange('select') },
    { id: 'hand', label: 'Hand/Pan Tool', shortcut: 'H', category: 'Tools', action: () => onToolChange('hand') },
    { id: 'pen', label: 'Pen/Draw Tool', shortcut: 'P', category: 'Tools', action: () => onToolChange('pen') },
    { id: 'line', label: 'Line Tool', shortcut: 'L', category: 'Tools', action: () => onToolChange('line') },
    { id: 'rect', label: 'Rectangle Tool', shortcut: 'R', category: 'Tools', action: () => onToolChange('rect') },
    { id: 'circle', label: 'Circle Tool', shortcut: 'C', category: 'Tools', action: () => onToolChange('circle') },
    { id: 'text', label: 'Text Tool', shortcut: 'T', category: 'Tools', action: () => onToolChange('text') },

    // Actions
    { id: 'undo', label: 'Undo', shortcut: '⌘Z', category: 'Edit', action: () => onAction('undo') },
    { id: 'redo', label: 'Redo', shortcut: '⌘⇧Z', category: 'Edit', action: () => onAction('redo') },
    { id: 'copy', label: 'Copy', shortcut: '⌘C', category: 'Edit', action: () => onAction('copy') },
    { id: 'paste', label: 'Paste', shortcut: '⌘V', category: 'Edit', action: () => onAction('paste') },
    { id: 'duplicate', label: 'Duplicate', shortcut: '⌘D', category: 'Edit', action: () => onAction('duplicate') },
    { id: 'delete', label: 'Delete Selected', shortcut: 'Del', category: 'Edit', action: () => onAction('delete') },
    { id: 'select-all', label: 'Select All', shortcut: '⌘A', category: 'Edit', action: () => onAction('selectAll') },
    { id: 'group', label: 'Group Objects', shortcut: '⌘G', category: 'Edit', action: () => onAction('group') },
    { id: 'ungroup', label: 'Ungroup', shortcut: '⌘⇧G', category: 'Edit', action: () => onAction('ungroup') },
    { id: 'lock', label: 'Lock Objects', category: 'Edit', action: () => onAction('lock') },
    { id: 'unlock', label: 'Unlock Objects', category: 'Edit', action: () => onAction('unlock') },

    // Alignment
    { id: 'align-left', label: 'Align Left', category: 'Align', action: () => onAction('align-left') },
    { id: 'align-center', label: 'Align Center', category: 'Align', action: () => onAction('align-center-h') },
    { id: 'align-right', label: 'Align Right', category: 'Align', action: () => onAction('align-right') },
    { id: 'align-top', label: 'Align Top', category: 'Align', action: () => onAction('align-top') },
    { id: 'align-middle', label: 'Align Middle', category: 'Align', action: () => onAction('align-center-v') },
    { id: 'align-bottom', label: 'Align Bottom', category: 'Align', action: () => onAction('align-bottom') },
    { id: 'flip-h', label: 'Flip Horizontal', category: 'Transform', action: () => onAction('flipH') },
    { id: 'flip-v', label: 'Flip Vertical', category: 'Transform', action: () => onAction('flipV') },
    { id: 'rotate-90', label: 'Rotate 90°', category: 'Transform', action: () => onAction('rotate90') },

    // View
    { id: 'grid', label: 'Toggle Grid', shortcut: 'G', category: 'View', action: () => onAction('toggleGrid') },
    { id: 'zoom-fit', label: 'Zoom to Fit', shortcut: '⌘0', category: 'View', action: () => onAction('zoomFit') },
    { id: 'zoom-in', label: 'Zoom In', shortcut: '+', category: 'View', action: () => onAction('zoomIn') },
    { id: 'zoom-out', label: 'Zoom Out', shortcut: '-', category: 'View', action: () => onAction('zoomOut') },

    // Export
    { id: 'export-png', label: 'Export as PNG', category: 'Export', action: () => onAction('exportPNG') },
    { id: 'export-svg', label: 'Export as SVG', category: 'Export', action: () => onAction('exportSVG') },
    { id: 'export-json', label: 'Export as JSON', category: 'Export', action: () => onAction('exportJSON') },
    { id: 'export-pdf', label: 'Export as PDF', category: 'Export', action: () => onAction('exportPDF') },
    { id: 'save', label: 'Save', shortcut: '⌘S', category: 'File', action: () => onAction('save') },

    // Track components
    { id: 'add-start', label: 'Add Start Zone', category: 'Track', action: () => onAction('addStart') },
    { id: 'add-finish', label: 'Add Finish Zone', category: 'Track', action: () => onAction('addFinish') },
    { id: 'add-checkpoint', label: 'Add Checkpoint', category: 'Track', action: () => onAction('addCheckpoint') },
    { id: 'add-junction-t', label: 'Add T-Junction', category: 'Track', action: () => onAction('addJunctionT') },
    { id: 'add-junction-x', label: 'Add Crossing', category: 'Track', action: () => onAction('addCrossing') },
    { id: 'add-gap', label: 'Add Track Gap', category: 'Track', action: () => onAction('addGap') },
    { id: 'validate', label: 'Validate Track', category: 'Track', action: () => onAction('validate') },
  ], [onToolChange, onAction]);

  const filtered = query
    ? commands.filter(c => c.label.toLowerCase().includes(query.toLowerCase()) || c.category.toLowerCase().includes(query.toLowerCase()))
    : commands;

  // Group by category
  const grouped = filtered.reduce<Record<string, Command[]>>((acc, cmd) => {
    if (!acc[cmd.category]) acc[cmd.category] = [];
    acc[cmd.category].push(cmd);
    return acc;
  }, {});

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]" onClick={onClose}>
      <div className="absolute inset-0 bg-white/50 dark:bg-black/60 backdrop-blur-sm transition-colors" />
      <div
        className="relative w-full max-w-lg bg-white dark:bg-[#0A0F1C] border border-gray-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden transition-colors"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-white/5">
          <svg className="w-4 h-4 text-gray-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command..."
            className="w-full bg-transparent text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 text-sm font-medium focus:outline-none px-4 py-4"
          />
          <kbd className="text-[10px] text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-white/5 px-1.5 py-0.5 rounded border border-gray-200 dark:border-white/10">ESC</kbd>
        </div>

        {/* Results */}
        <div className="max-h-[50vh] overflow-y-auto py-2">
          {Object.entries(grouped).map(([category, cmds]) => (
            <div key={category}>
              <p className="px-4 py-1.5 text-[10px] font-semibold text-gray-500 dark:text-gray-600 uppercase tracking-wider">{category}</p>
              {cmds.map(cmd => (
                <button
                  key={cmd.id}
                  onClick={() => { cmd.action(); onClose(); }}
                  className="w-full flex items-center justify-between px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white transition-all"
                >
                  <span>{cmd.label}</span>
                  {cmd.shortcut && (
                    <kbd className="text-[10px] text-gray-600 dark:text-gray-500 bg-gray-100 dark:bg-white/5 px-1.5 py-0.5 rounded border border-gray-200 dark:border-white/10">{cmd.shortcut}</kbd>
                  )}
                </button>
              ))}
            </div>
          ))}

          {filtered.length === 0 && (
            <div className="px-4 py-8 text-center">
              <p className="text-xs text-gray-500">No commands found for "{query}"</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
