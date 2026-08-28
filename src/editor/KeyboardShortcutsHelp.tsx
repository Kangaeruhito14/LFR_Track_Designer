/**
 * KeyboardShortcutsHelp — Full-screen overlay showing all keyboard shortcuts
 */
import React from 'react';
import { getShortcutsByCategory } from './shortcuts';

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function KeyboardShortcutsHelp({ open, onClose }: Props) {
  if (!open) return null;

  const grouped = getShortcutsByCategory();

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-white/50 dark:bg-black/60 backdrop-blur-sm transition-colors" />
      <div
        className="relative w-full max-w-2xl max-h-[80vh] bg-white dark:bg-[#0A0F1C] border border-gray-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden transition-colors"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-white/5">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Keyboard Shortcuts</h2>
            <p className="text-[10px] text-gray-500 mt-0.5">Press <kbd className="px-1 py-0.5 bg-gray-100 dark:bg-white/5 rounded border border-gray-200 dark:border-white/10 text-[9px]">?</kbd> to toggle this panel</p>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 transition-all"
          >
            ✕
          </button>
        </div>

        {/* Shortcuts grid */}
        <div className="overflow-y-auto p-6" style={{ maxHeight: 'calc(80vh - 60px)' }}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {Object.entries(grouped).map(([category, shortcuts]) => (
              <div key={category}>
                <h3 className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-3">{category}</h3>
                <div className="space-y-1.5">
                  {shortcuts.map(s => (
                    <div key={s.key} className="flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-gray-50 dark:hover:bg-white/[0.02] transition-all">
                      <span className="text-xs text-gray-600 dark:text-gray-400">{s.description}</span>
                      <kbd className="text-[10px] text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-white/5 px-2 py-0.5 rounded border border-gray-200 dark:border-white/10 font-mono min-w-[40px] text-center">
                        {s.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Additional tips */}
          <div className="mt-8 p-4 rounded-xl border border-gray-200 dark:border-white/5 bg-white/[0.01]">
            <h3 className="text-[10px] font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-2">Tips</h3>
            <ul className="space-y-1.5 text-[11px] text-gray-500">
              <li className="flex items-start gap-2">
                <span className="text-emerald-400 mt-0.5">•</span>
                Hold <kbd className="px-1 bg-gray-100 dark:bg-white/5 rounded border border-gray-200 dark:border-white/10 text-[9px]">Shift</kbd> while drawing to constrain proportions
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-400 mt-0.5">•</span>
                Use <kbd className="px-1 bg-gray-100 dark:bg-white/5 rounded border border-gray-200 dark:border-white/10 text-[9px]">Ctrl+K</kbd> to open the command palette for quick access to any action
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-400 mt-0.5">•</span>
                Right-click on any object for context-specific actions
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-400 mt-0.5">•</span>
                Scroll wheel zooms centered on your cursor position
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
