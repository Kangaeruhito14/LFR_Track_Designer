/** Choosing which way the robot goes at a junction. */
import type { Turn } from '@/core/document/types';
import { setTurn } from '@/core/topology/route';
import type { Choice } from '../analysis.worker';
import { edit } from './store';

export const TURN_NAME: Readonly<Record<Turn, string>> = { left: 'Left', straight: 'Straight on', right: 'Right' };

export const chooseTurn = (choice: Choice, turn: Turn | null): void => { edit('Choose the way', (doc) => setTurn(doc, choice.arrive, turn)); };

export function nextTurn(choice: Choice): void {
  const turns = choice.options.map((o) => o.turn);
  const at = turns.indexOf(choice.taken ?? turns[0]);
  chooseTurn(choice, turns[(at + 1) % turns.length]);
}
