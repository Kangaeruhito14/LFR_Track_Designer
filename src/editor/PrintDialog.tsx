/**
 * PrintDialog — the print preview §94 asks for, before a PDF is written.
 *
 * "Before PDF export: show print preview. Options: paper size, orientation,
 * margins, scale, crop marks, dimensions, center, tile across pages."
 *
 * The preview is not a mock-up of the output — it is drawn from
 * `planSheet()` and `projectToPaper()`, the same two functions the PDF writer
 * uses. If the sheet layout ever changes, the preview changes with it, because
 * there is only one implementation of where things land on the page.
 */
import React, { useMemo } from 'react';
import {
  PAPER_SIZES,
  SCALE_CHOICES,
  paperExtent,
  planSheet,
  projectToPaper,
  sheetCount,
  type PaperSize,
  type PrintOptions,
} from './export-pdf';
import type { TrackModel } from './track-model';

interface Props {
  open: boolean;
  model: TrackModel | null;
  options: PrintOptions;
  onChange: (next: PrintOptions) => void;
  onExport: () => void;
  onClose: () => void;
}

const STROKE: Record<string, string> = {
  centreline: '#111111',
  junction: '#b43c14',
  marker: '#146e3c',
  checkpoint: '#1e5aaa',
  gap: '#c88c14',
  bridge: '#783ca0',
  obstacle: '#6e6e6e',
  annotation: '#8c8c8c',
};

export default function PrintDialog({ open, model, options, onChange, onExport, onClose }: Props) {
  const paper = paperExtent(options.paper, options.orientation);
  const sheets = useMemo(
    () => (model ? sheetCount(model, options) : { cols: 1, rows: 1 }),
    [model, options],
  );
  const placement = useMemo(() => (model ? planSheet(model, options) : null), [model, options]);

  if (!open) return null;

  const set = <K extends keyof PrintOptions>(k: K, v: PrintOptions[K]) =>
    onChange({ ...options, [k]: v });

  const total = sheets.cols * sheets.rows;

  return (
    <div
      className="absolute inset-0 z-[60] flex items-center justify-center bg-gray-900/40 dark:bg-black/60 backdrop-blur-sm p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Print preview"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-full overflow-hidden flex flex-col rounded-2xl bg-white dark:bg-[#0A0F1C] border border-gray-200 dark:border-white/10 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 dark:border-white/5">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Print preview</h2>
          <button
            onClick={onClose}
            aria-label="Close print preview"
            className="p-1 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-5 p-5 overflow-y-auto">
          {/* Preview */}
          <div className="flex-1 min-w-0">
            <div className="rounded-xl bg-gray-100 dark:bg-white/5 p-4 flex items-center justify-center">
              <svg
                viewBox={`0 0 ${paper.w} ${paper.h}`}
                className="w-full max-h-[46vh] drop-shadow-lg"
                role="img"
                aria-label={`A ${options.paper.toUpperCase()} ${options.orientation} sheet at scale 1:${placement?.scale ?? 1}`}
              >
                <rect x={0} y={0} width={paper.w} height={paper.h} fill="#ffffff" />
                <rect
                  x={options.marginMm}
                  y={options.marginMm}
                  width={paper.w - options.marginMm * 2}
                  height={paper.h - options.marginMm * 2}
                  fill="none"
                  stroke="#d4d4d8"
                  strokeWidth={0.3}
                  strokeDasharray="2 2"
                />

                {model && placement &&
                  model.elements.map((el) => {
                    if (el.points.length < 2) return null;
                    const d = el.points
                      .map((pt, i) => {
                        const q = projectToPaper(placement, pt.x, pt.y);
                        return `${i === 0 ? 'M' : 'L'} ${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
                      })
                      .join(' ');
                    return (
                      <path
                        key={el.index}
                        d={d + (el.closed ? ' Z' : '')}
                        fill="none"
                        stroke={STROKE[el.kind] ?? STROKE.annotation}
                        strokeWidth={
                          el.kind === 'centreline'
                            ? Math.max(0.12, model.trackWidthMm / placement.scale)
                            : 0.35
                        }
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    );
                  })}

                {options.titleBlock && (
                  <line
                    x1={options.marginMm}
                    y1={paper.h - options.marginMm - 18}
                    x2={paper.w - options.marginMm}
                    y2={paper.h - options.marginMm - 18}
                    stroke="#a1a1aa"
                    strokeWidth={0.3}
                  />
                )}
              </svg>
            </div>
            <p className="mt-2 text-[11px] text-gray-500 text-center">
              {options.paper.toUpperCase()} {options.orientation} · scale 1:
              {placement?.scale ?? 1} ·{' '}
              {total > 1 ? `${total} sheets (${sheets.cols}×${sheets.rows})` : '1 sheet'}
            </p>
          </div>

          {/* Options */}
          <div className="w-full sm:w-56 shrink-0 space-y-3">
            <Field label="Paper size">
              <Select
                value={options.paper}
                onChange={(v) => set('paper', v as PaperSize)}
                options={PAPER_SIZES.map((p) => [p, p.toUpperCase()])}
              />
            </Field>

            <Field label="Orientation">
              <Select
                value={options.orientation}
                onChange={(v) => set('orientation', v as PrintOptions['orientation'])}
                options={[
                  ['landscape', 'Landscape'],
                  ['portrait', 'Portrait'],
                ]}
              />
            </Field>

            <Field label="Scale">
              <Select
                value={String(options.scaleDenominator)}
                onChange={(v) => set('scaleDenominator', v === 'fit' ? 'fit' : Number(v))}
                options={SCALE_CHOICES.map((s) => [String(s), s === 'fit' ? 'Fit to page' : `1:${s}`])}
              />
            </Field>

            <Field label={`Margin — ${options.marginMm} mm`}>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={options.marginMm}
                onChange={(e) => set('marginMm', Number(e.target.value))}
                className="w-full accent-blue-600"
                aria-label="Margin in millimetres"
              />
            </Field>

            <div className="space-y-1.5 pt-1">
              <Check label="Dimensions" checked={options.dimensions} onChange={(v) => set('dimensions', v)} />
              <Check label="Crop marks" checked={options.cropMarks} onChange={(v) => set('cropMarks', v)} />
              <Check label="Title block" checked={options.titleBlock} onChange={(v) => set('titleBlock', v)} />
              <Check label="Tile across pages" checked={options.tile} onChange={(v) => set('tile', v)} />
            </div>

            {options.scaleDenominator === 1 && !options.tile && total === 1 && (
              <p className="text-[10px] text-amber-600 dark:text-amber-400 leading-snug">
                At 1:1 anything larger than the sheet is cut off. Turn on tiling
                to continue across pages.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-200 dark:border-white/5">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-900/5 dark:hover:bg-white/5 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onExport}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            Export PDF
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[10px] uppercase tracking-wide text-gray-500 mb-1">{label}</span>
      {children}
    </label>
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full px-2 py-1.5 rounded-lg text-xs bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="rounded accent-blue-600"
      />
      <span className="text-xs text-gray-700 dark:text-gray-300">{label}</span>
    </label>
  );
}
