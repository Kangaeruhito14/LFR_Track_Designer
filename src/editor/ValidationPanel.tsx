/**
 * ValidationPanel — what the validator found, stated plainly.
 *
 * This panel used to end with "✓ No issues found — track looks good!" whenever
 * the errors and warnings arrays were both empty, which on a track the
 * validator could not see meant it congratulated the user on a design that had
 * no start, no finish and no measurable line. The success state is now gated on
 * there actually being a track that passes, and the failing case names what is
 * wrong instead of staying silent.
 *
 * Layout follows §129 (project statistics), §130 (a transparent Design
 * Complexity Score, shown with its breakdown so no number is unexplained) and
 * §131 (design insights in the language a competitor uses).
 */
import React, { useState } from 'react';
import type { ValidationResult, ValidationIssue } from './validator';

interface Props {
  result: ValidationResult | null;
  open: boolean;
  onClose: () => void;
  onHighlightObject?: (index: number) => void;
}

const BAND_STYLE: Record<string, string> = {
  Beginner: 'text-sky-600 dark:text-sky-400',
  Intermediate: 'text-emerald-600 dark:text-emerald-400',
  Advanced: 'text-amber-600 dark:text-amber-400',
  Extreme: 'text-rose-600 dark:text-rose-400',
};

export default function ValidationPanel({ result, open, onClose, onHighlightObject }: Props) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  if (!open || !result) return null;

  const { stats, errors, warnings, info } = result;
  const clean = errors.length === 0 && warnings.length === 0;
  const runnable = result.isValid && stats.trackSegments > 0;

  return (
    <div className="absolute right-4 top-14 w-[22rem] max-h-[calc(100%-5rem)] flex flex-col bg-white dark:bg-[#0A0F1C] border border-gray-200 dark:border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-white/5">
        <div className="flex items-center gap-2">
          <span className="text-lg">{runnable ? (warnings.length ? '⚠️' : '✅') : '⛔'}</span>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
            {runnable ? (warnings.length ? 'Runnable, with cautions' : 'Ready to run') : 'Not runnable yet'}
          </h3>
        </div>
        <button
          onClick={onClose}
          aria-label="Close validation panel"
          className="p-1 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
        >
          ✕
        </button>
      </div>

      <div className="overflow-y-auto">
        {/* Score */}
        <div className="px-4 py-4 border-b border-gray-200 dark:border-white/5">
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-[10px] text-gray-500 uppercase font-medium tracking-wide">
              Design Complexity
            </span>
            <span className={`text-lg font-bold tabular-nums ${BAND_STYLE[result.band]}`}>
              {result.score}
              <span className="text-xs font-normal text-gray-400">/100</span>
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-white/5 overflow-hidden">
            <div
              className={`h-full rounded-full bg-current transition-all duration-500 ${BAND_STYLE[result.band]}`}
              style={{ width: `${result.score}%` }}
            />
          </div>
          <div className="flex items-center justify-between mt-1.5">
            <span className={`text-[11px] font-medium ${BAND_STYLE[result.band]}`}>{result.band}</span>
            {result.scoreBreakdown.length > 0 && (
              <button
                onClick={() => setShowBreakdown((v) => !v)}
                className="text-[10px] text-gray-500 hover:text-gray-900 dark:hover:text-white underline underline-offset-2 transition-colors"
              >
                {showBreakdown ? 'hide' : 'how is this calculated?'}
              </button>
            )}
          </div>

          {showBreakdown && (
            <div className="mt-2 pt-2 border-t border-gray-200 dark:border-white/5 space-y-1">
              {result.scoreBreakdown.map((f) => (
                <div key={f.label} className="flex items-baseline justify-between gap-2">
                  <span className="text-[10px] text-gray-600 dark:text-gray-400">
                    {f.label} <span className="text-gray-400 dark:text-gray-600">— {f.detail}</span>
                  </span>
                  <span className="text-[10px] tabular-nums text-gray-900 dark:text-white">+{f.points}</span>
                </div>
              ))}
              <p className="text-[10px] text-gray-400 dark:text-gray-600 pt-1 leading-relaxed">
                Measures how demanding this design is to follow. It is not a
                universal difficulty rating — that depends on your robot, the
                surface and the rules.
              </p>
            </div>
          )}
        </div>

        {/* Statistics — §129 */}
        <div className="px-4 py-3 border-b border-gray-200 dark:border-white/5">
          <p className="text-[10px] text-gray-500 uppercase font-medium mb-2 tracking-wide">
            Track Statistics
          </p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            <Stat label="Path length" value={stats.lengthLabel} />
            <Stat label="Sharpest turn" value={stats.minRadiusLabel} />
            <Stat label="Turns" value={String(stats.turns)} />
            <Stat label="Crossings" value={String(stats.crossings)} />
            <Stat label="Segments" value={String(stats.trackSegments)} />
            <Stat label="Junctions" value={String(stats.junctions)} />
            <Stat label="Gaps" value={String(stats.gaps)} />
            <Stat label="Obstacles" value={String(stats.obstacles)} />
            <Stat label="Checkpoints" value={String(stats.checkpoints)} />
            <Stat label="Objects" value={String(stats.totalObjects)} />
          </div>
          <div className="mt-2 pt-2 border-t border-gray-200 dark:border-white/5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Flag ok={stats.hasStart} label="Start" />
            <Flag ok={stats.hasFinish} label="Finish" />
            <Flag ok={stats.closedCircuit} label="Closed loop" />
            {stats.extentMm.width > 0 && (
              <span className="text-[10px] text-gray-500">
                {stats.extentMm.width} × {stats.extentMm.height} mm used
              </span>
            )}
          </div>
        </div>

        {/* Issues */}
        <div>
          <IssueList
            title="Must fix"
            tone="error"
            issues={errors}
            onHighlight={onHighlightObject}
          />
          <IssueList
            title="Worth checking"
            tone="warning"
            issues={warnings}
            onHighlight={onHighlightObject}
          />
          <IssueList title="Notes" tone="info" issues={info} onHighlight={onHighlightObject} />

          {clean && stats.trackSegments > 0 && (
            <div className="px-4 py-4 text-center">
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                ✓ No issues found — start, finish and geometry all check out.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-[10px] text-gray-500">{label}</span>
      <span className="text-[10px] text-gray-900 dark:text-white font-medium tabular-nums">{value}</span>
    </div>
  );
}

function Flag({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`text-[10px] ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-500 dark:text-gray-500'}`}
    >
      {ok ? '✓' : '✗'} {label}
    </span>
  );
}

const TONE: Record<string, { head: string; hover: string; body: string }> = {
  error: {
    head: 'text-rose-600 dark:text-rose-400',
    hover: 'hover:bg-rose-500/10',
    body: 'text-gray-700 dark:text-gray-300',
  },
  warning: {
    head: 'text-amber-600 dark:text-amber-400',
    hover: 'hover:bg-amber-500/10',
    body: 'text-gray-700 dark:text-gray-300',
  },
  info: {
    head: 'text-gray-500',
    hover: 'hover:bg-gray-900/5 dark:hover:bg-white/5',
    body: 'text-gray-600 dark:text-gray-400',
  },
};

function IssueList({
  title,
  tone,
  issues,
  onHighlight,
}: {
  title: string;
  tone: 'error' | 'warning' | 'info';
  issues: ValidationIssue[];
  onHighlight?: (index: number) => void;
}) {
  if (issues.length === 0) return null;
  const t = TONE[tone];
  return (
    <div className="px-4 py-2 border-b border-gray-200 dark:border-white/5 last:border-b-0">
      <p className={`text-[10px] uppercase font-medium mb-1 tracking-wide ${t.head}`}>
        {title} ({issues.length})
      </p>
      {issues.map((issue, i) => {
        const clickable = issue.objectIndex !== undefined;
        return (
          <button
            key={`${issue.code}-${i}`}
            onClick={() => clickable && onHighlight?.(issue.objectIndex!)}
            disabled={!clickable}
            className={`w-full text-left px-2 py-1.5 rounded-lg transition-colors mb-0.5 ${clickable ? t.hover + ' cursor-pointer' : 'cursor-default'}`}
          >
            <p className={`text-[11px] leading-snug ${t.body}`}>{issue.message}</p>
          </button>
        );
      })}
    </div>
  );
}
