/** Choosing which way the robot goes at a junction. */
import type { Turn } from '@/core/document/types';
import { setTurn } from '@/core/topology/route';
import type { Choice } from '../analysis.worker';
import { edit } from './store';

export const TURN_NAME: Readonly<Record<Turn, string>> = { left: 'Left', straight: 'Straight on', right: 'Right' };

const AGAIN = ['', 'second time', 'third time', 'fourth time'];

/** What to call every choice: the junctions are counted, and coming back to one is the second time there. */
export function namesOf(choices: readonly Pick<Choice, 'node'>[]): { readonly junction: string; readonly again: string }[] {
  const seen = new Map<number, { readonly number: number; times: number }>();
  return choices.map(({ node }) => {
    const here = seen.get(node) ?? { number: seen.size + 1, times: 0 };
    seen.set(node, here);
    here.times++;
    return { junction: `Junction ${here.number}`, again: AGAIN[here.times - 1] ?? `${here.times}th time` };
  });
}

export const chooseTurn = (choice: Choice, turn: Turn | null): void => { edit('Choose the way', (doc) => setTurn(doc, choice.arrive, turn)); };

export function nextTurn(choice: Choice): void {
  const turns = choice.options.map((o) => o.turn);
  const at = turns.indexOf(choice.taken ?? turns[0]);
  chooseTurn(choice, turns[(at + 1) % turns.length]);
}
