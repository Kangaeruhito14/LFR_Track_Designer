/** The state of the checks in a few words, for the top bar and the tab of the checks. */
import { countsOf, problemsOf } from '@/core/rules/report';
import { useAnalysis } from './analysis';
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
  const problems = problemsOf(result.report);
  // The button has room for what matters most. The panel names the rest.
  const [most] = countsOf(problems);
  if (!most) return { tone: 'good', text: 'No problems found' };
  return { tone: problems[0].severity === 'error' ? 'bad' : 'warn', text: most };
}
