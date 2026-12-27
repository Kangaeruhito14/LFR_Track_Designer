/** The state of the checks in a few words, for the top bar and the checks panel. */
import { allFindings } from '@/core/rules/report';
import { useAnalysis } from './analysis';
import { countOf } from './elements';
import { useStudio } from './store';

export interface CheckState {
  readonly tone: 'good' | 'bad' | 'warn' | 'idle';
  readonly text: string;
}

export function useCheckState(): CheckState {
  const { result, of, state } = useAnalysis();
  const doc = useStudio((s) => s.history.present);
  if (doc.elements.length === 0) return { tone: 'idle', text: 'Nothing to check yet' };
  if (state === 'too-slow' || state === 'failed') return { tone: 'warn', text: 'Not checked' };
  if (!result || (state === 'waiting' && of !== doc && !of)) return { tone: 'idle', text: 'Checking…' };
  const found = allFindings(result.report);
  const errors = found.filter((f) => f.severity === 'error').length;
  const warnings = found.filter((f) => f.severity === 'warning').length;
  if (errors > 0) return { tone: 'bad', text: countOf(errors, 'problem') };
  if (warnings > 0) return { tone: 'warn', text: countOf(warnings, 'warning') };
  return { tone: 'good', text: 'No problems found' };
}
