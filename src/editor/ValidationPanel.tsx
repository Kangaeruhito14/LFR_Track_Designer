/**
 * ValidationPanel — Shows track validation results inside the editor
 */
import React, { useState } from 'react';
import type { ValidationResult } from './validator';

interface Props {
  result: ValidationResult | null;
  open: boolean;
  onClose: () => void;
  onHighlightObject?: (index: number) => void;
}

export default function ValidationPanel({ result, open, onClose, onHighlightObject }: Props) {
  if (!open || !result) return null;

  const scoreColor = result.score >= 70 ? 'text-emerald-400' : result.score >= 40 ? 'text-yellow-400' : 'text-red-400';
  const scoreBg = result.score >= 70 ? 'bg-emerald-500/10' : result.score >= 40 ? 'bg-yellow-500/10' : 'bg-red-500/10';

  return (
    <div className="absolute right-4 top-14 w-80 bg-[#0A0F1C] border border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <span className={`text-lg`}>{result.isValid ? '✅' : '⚠️'}</span>
          <h3 className="text-xs font-semibold text-white">Track Validation</h3>
        </div>
        <button onClick={onClose} className="w-6 h-6 rounded-lg flex items-center justify-center text-gray-500 hover:text-white hover:bg-white/5 transition-all text-xs">✕</button>
      </div>

      {/* Score */}
      <div className="px-4 py-4 border-b border-white/5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] text-gray-500 uppercase font-medium">Complexity Score</span>
          <span className={`text-lg font-bold ${scoreColor}`}>{result.score}/100</span>
        </div>
        <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${scoreBg.replace('/10', '/30')}`}
            style={{ width: `${result.score}%` }}
          />
        </div>
      </div>

      {/* Stats */}
      <div className="px-4 py-3 border-b border-white/5">
        <p className="text-[10px] text-gray-500 uppercase font-medium mb-2">Track Statistics</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            ['Objects', result.stats.totalObjects],
            ['Segments', result.stats.trackSegments],
            ['Junctions', result.stats.junctions],
            ['Checkpoints', result.stats.checkpoints],
            ['Gaps', result.stats.gaps],
            ['Markers', result.stats.markers],
          ].map(([label, value]) => (
            <div key={String(label)} className="flex items-center justify-between">
              <span className="text-[10px] text-gray-500">{label}</span>
              <span className="text-[10px] text-white font-medium">{value}</span>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3 mt-2 pt-2 border-t border-white/5">
          <span className={`text-[10px] ${result.stats.hasStart ? 'text-emerald-400' : 'text-gray-600'}`}>
            {result.stats.hasStart ? '✓' : '✗'} Start
          </span>
          <span className={`text-[10px] ${result.stats.hasFinish ? 'text-emerald-400' : 'text-gray-600'}`}>
            {result.stats.hasFinish ? '✓' : '✗'} Finish
          </span>
        </div>
      </div>

      {/* Issues */}
      <div className="max-h-48 overflow-y-auto">
        {result.errors.length > 0 && (
          <div className="px-4 py-2">
            <p className="text-[10px] text-red-400 uppercase font-medium mb-1">Errors ({result.errors.length})</p>
            {result.errors.map((err, i) => (
              <button
                key={i}
                onClick={() => err.objectIndex !== undefined && onHighlightObject?.(err.objectIndex)}
                className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-red-500/5 transition-all mb-0.5"
              >
                <p className="text-[10px] text-red-300">{err.message}</p>
              </button>
            ))}
          </div>
        )}

        {result.warnings.length > 0 && (
          <div className="px-4 py-2">
            <p className="text-[10px] text-yellow-400 uppercase font-medium mb-1">Warnings ({result.warnings.length})</p>
            {result.warnings.map((warn, i) => (
              <button
                key={i}
                onClick={() => warn.objectIndex !== undefined && onHighlightObject?.(warn.objectIndex)}
                className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-yellow-500/5 transition-all mb-0.5"
              >
                <p className="text-[10px] text-yellow-300">{warn.message}</p>
              </button>
            ))}
          </div>
        )}

        {result.errors.length === 0 && result.warnings.length === 0 && (
          <div className="px-4 py-4 text-center">
            <p className="text-[10px] text-emerald-400">✓ No issues found — track looks good!</p>
          </div>
        )}
      </div>
    </div>
  );
}
