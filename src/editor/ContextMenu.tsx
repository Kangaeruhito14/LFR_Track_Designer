/**
 * ContextMenu — Right-click context menu for the editor canvas
 */
import React, { useEffect, useRef } from 'react';

interface MenuItem {
  label: string;
  shortcut?: string;
  icon?: string;
  action: () => void;
  divider?: boolean;
  disabled?: boolean;
  danger?: boolean;
}

interface Props {
  x: number;
  y: number;
  visible: boolean;
  onClose: () => void;
  items: MenuItem[];
}

export default function ContextMenu({ x, y, visible, onClose, items }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!visible) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const keyHandler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };

    // Register on the next tick, not this one.
    //
    // The right-click that opens this menu is still bubbling when React mounts
    // the component and runs this effect. `document` sits above the canvas in
    // that bubble path, so a listener added here is invoked for the very event
    // that opened the menu — the target is the canvas, not the menu, so it
    // closed itself immediately and the menu never appeared at all.
    const arm = window.setTimeout(() => {
      document.addEventListener('mousedown', handler);
    }, 0);
    document.addEventListener('keydown', keyHandler);

    return () => {
      window.clearTimeout(arm);
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('keydown', keyHandler);
    };
  }, [visible, onClose]);

  if (!visible) return null;

  // Adjust position to stay within viewport
  const menuWidth = 220;
  const menuHeight = items.length * 36;
  const adjX = x + menuWidth > window.innerWidth ? x - menuWidth : x;
  const adjY = y + menuHeight > window.innerHeight ? y - menuHeight : y;

  return (
    <div
      ref={ref}
      className="fixed z-[90] min-w-[200px] bg-white dark:bg-[#0A0F1C] border border-gray-200 dark:border-white/10 rounded-xl shadow-2xl py-1.5 overflow-hidden animate-in fade-in zoom-in-95 duration-100 transition-colors"
      style={{ left: adjX, top: adjY }}
    >
      {items.map((item, i) => (
        <React.Fragment key={i}>
          {item.divider && <div className="h-px bg-gray-200 dark:bg-white/5 my-1.5 mx-3" />}
          <button
            onClick={() => { if (!item.disabled) { item.action(); onClose(); } }}
            disabled={item.disabled}
            className={`w-full flex items-center justify-between px-3 py-2 text-xs transition-all ${
              item.disabled
                ? 'text-gray-600 dark:text-gray-400 dark:text-gray-600 cursor-not-allowed'
                : item.danger
                  ? 'text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2">
              {item.icon && <span className="text-sm w-4 text-center">{item.icon}</span>}
              <span>{item.label}</span>
            </span>
            {item.shortcut && (
              <kbd className="text-[9px] text-gray-600 dark:text-gray-400 dark:text-gray-600 bg-gray-100 dark:bg-white/5 px-1 py-0.5 rounded border border-gray-200 dark:border-white/10 ml-4">{item.shortcut}</kbd>
            )}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}

/**
 * Generate context menu items for the editor
 */
export function getEditorContextMenuItems(params: {
  hasSelection: boolean;
  selectionCount: number;
  isGroup: boolean;
  isLocked: boolean;
  onAction: (action: string) => void;
}): MenuItem[] {
  const { hasSelection, selectionCount, isGroup, isLocked, onAction } = params;

  const items: MenuItem[] = [];

  if (hasSelection) {
    items.push(
      { label: 'Copy', shortcut: 'Ctrl+C', icon: '📋', action: () => onAction('copy') },
      { label: 'Paste', shortcut: 'Ctrl+V', icon: '📄', action: () => onAction('paste') },
      { label: 'Duplicate', shortcut: 'Ctrl+D', icon: '⊕', action: () => onAction('duplicate') },
      { label: 'Delete', shortcut: 'Del', icon: '🗑', action: () => onAction('delete'), divider: true, danger: true },
    );

    if (selectionCount > 1) {
      items.push(
        { label: 'Group', shortcut: 'Ctrl+G', icon: '⬚', action: () => onAction('group'), divider: true },
      );
    }

    if (isGroup) {
      items.push(
        { label: 'Ungroup', shortcut: 'Ctrl+Shift+G', icon: '⬚', action: () => onAction('ungroup'), divider: true },
      );
    }

    items.push(
      { label: isLocked ? 'Unlock' : 'Lock', icon: isLocked ? '🔓' : '🔒', action: () => onAction(isLocked ? 'unlock' : 'lock'), divider: true },
      { label: 'Bring to Front', icon: '⬆', action: () => onAction('bringToFront') },
      { label: 'Send to Back', icon: '⬇', action: () => onAction('sendToBack') },
      { label: 'Flip Horizontal', icon: '↔', action: () => onAction('flipH'), divider: true },
      { label: 'Flip Vertical', icon: '↕', action: () => onAction('flipV') },
      { label: 'Rotate 90°', icon: '↻', action: () => onAction('rotate90') },
    );
  } else {
    items.push(
      { label: 'Paste', shortcut: 'Ctrl+V', icon: '📄', action: () => onAction('paste') },
      { label: 'Select All', shortcut: 'Ctrl+A', icon: '⬚', action: () => onAction('selectAll'), divider: true },
      { label: 'Toggle Grid', shortcut: 'G', icon: '▦', action: () => onAction('toggleGrid') },
      { label: 'Zoom to Fit', shortcut: 'Ctrl+0', icon: '🔍', action: () => onAction('zoomFit'), divider: true },
      { label: 'Validate Track', icon: '✓', action: () => onAction('validate') },
    );
  }

  return items;
}
