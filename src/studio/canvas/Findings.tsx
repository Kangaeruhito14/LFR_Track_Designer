/** Pins at the places the checks found something. */
import { useMemo } from 'react';
import { allFindings } from '@/core/rules/report';
import type { Finding } from '@/core/rules/types';
import { useAnalysis } from '../state/analysis';
import { set, useStudio } from '../state/store';
import { type View, toScreen } from './view';

const MOST_PINS = 150;
/** From here on small dots are drawn, so that the track can still be seen. */
const CROWDED = 20;

/** What was found on the track as it is now. Empty while a new check is running. */
export function useFindings(): readonly Finding[] {
  const doc = useStudio((s) => s.history.present);
  const { result, of } = useAnalysis();
  return useMemo(() => (result && of === doc ? allFindings(result.report) : []), [result, of, doc]);
}

const ICON = { error: 'M-3-3l6 6M3-3l-6 6', warning: 'M0-4.2v4.8M0 3.5v.1', info: 'M0-.5v4M0-3.6v.1' } as const;

export function Findings({ view }: { view: View }) {
  const shown = useStudio((s) => (s.settings.showFindings || s.panel === 'checks') && s.draft === null && s.tool !== 'pen' && s.tool !== 'place');
  const focus = useStudio((s) => s.finding);
  const findings = useFindings();
  if (!shown) return null;
  const crowded = findings.reduce((n, f) => n + (f.severity === 'info' ? 0 : f.at.length), 0) > CROWDED;
  const pins = findings.flatMap((f) => f.at.map((point, i) => ({ f, point, i })));
  // Serious ones lie on top. The one that is pointed out comes last, above all others, and never falls under the limit.
  const others = pins.filter(({ f }) => f.severity !== 'info' && f.id !== focus).slice(0, MOST_PINS).reverse();
  return (
    <>
      {[...others, ...pins.filter(({ f }) => f.id === focus)].map(({ f, point, i }) => {
        const p = toScreen(view, point);
        return (
          <g
            key={`${f.id}-${i}`} className={`pin pin-${f.severity}${f.id === focus ? ' is-on' : ''}`} transform={`translate(${p.x} ${p.y})`}
            onPointerDown={(e) => { e.stopPropagation(); set({ finding: f.id, panel: 'checks' }); }}
          >
            <title>{f.title}</title>
            {f.id === focus && <circle className="pin-ring" r={15} />}
            {crowded && f.id !== focus ? <circle className="pin-body" r={5.5} /> : (
              <>
                <path className="pin-body" d="M0 0l-5-7a9 9 0 1 1 10 0z" />
                <path className="pin-mark" d={ICON[f.severity]} transform="translate(0 -14)" />
              </>
            )}
          </g>
        );
      })}
    </>
  );
}
