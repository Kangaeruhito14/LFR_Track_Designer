/**
 * Keyboard shortcuts reference — displayed in command palette or help panel
 */

export interface Shortcut {
  key: string;
  description: string;
  category: string;
}

export const SHORTCUTS: Shortcut[] = [
  // Tools
  { key: 'V', description: 'Select tool', category: 'Tools' },
  { key: 'H', description: 'Hand/Pan tool', category: 'Tools' },
  { key: 'P', description: 'Pen/Draw tool', category: 'Tools' },
  { key: 'L', description: 'Line tool', category: 'Tools' },
  { key: 'A', description: 'Arc tool', category: 'Tools' },
  { key: 'R', description: 'Rectangle tool', category: 'Tools' },
  { key: 'C', description: 'Circle tool', category: 'Tools' },
  { key: 'T', description: 'Text tool', category: 'Tools' },
  { key: 'M', description: 'Measure tool', category: 'Tools' },
  { key: 'E', description: 'Eraser tool', category: 'Tools' },

  // Actions
  { key: 'Ctrl+Z', description: 'Undo', category: 'Actions' },
  { key: 'Ctrl+Shift+Z', description: 'Redo', category: 'Actions' },
  { key: 'Ctrl+Y', description: 'Redo', category: 'Actions' },
  { key: 'Ctrl+S', description: 'Save', category: 'Actions' },
  { key: 'Ctrl+A', description: 'Select all', category: 'Actions' },
  { key: 'Ctrl+K', description: 'Command palette', category: 'Actions' },
  { key: 'Delete', description: 'Delete selected', category: 'Actions' },
  { key: 'Backspace', description: 'Delete selected', category: 'Actions' },

  // View
  { key: 'G', description: 'Toggle grid', category: 'View' },
  { key: '+', description: 'Zoom in', category: 'View' },
  { key: '-', description: 'Zoom out', category: 'View' },
  { key: 'Ctrl+0', description: 'Reset zoom to 100%', category: 'View' },
  { key: 'Space (hold)', description: 'Temporary pan tool', category: 'View' },
  { key: 'Scroll wheel', description: 'Zoom at cursor', category: 'View' },
];

/**
 * Group shortcuts by category
 */
export function getShortcutsByCategory(): Record<string, Shortcut[]> {
  const grouped: Record<string, Shortcut[]> = {};
  for (const s of SHORTCUTS) {
    if (!grouped[s.category]) grouped[s.category] = [];
    grouped[s.category].push(s);
  }
  return grouped;
}
