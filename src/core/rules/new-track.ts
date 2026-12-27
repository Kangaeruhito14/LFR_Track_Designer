/** An empty track that follows a rulebook from the start: its board, its line and its limits. */
import { createDocument } from '../document/create';
import type { TrackDocument } from '../document/types';
import type { RuleProfile } from './types';

export function newTrackFor(profile: RuleProfile): TrackDocument {
  const { board } = profile;
  const doc = createDocument({ title: `${profile.name} track`, ...(board && { widthMm: board.widthMm, heightMm: board.heightMm }) });
  return {
    ...doc,
    rules: { profileId: profile.id },
    ...(board && { line: { ...doc.line, widthMm: board.lineMm, ...(board.dark && { color: '#ffffff' }) } }),
    ...(board?.dark && { board: { ...doc.board, color: '#000000' } }),
  };
}
