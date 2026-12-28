/** The parts a person has kept. They belong to this browser and not to one track, so every tab shows the same ones. */
import { create } from 'zustand';
import { boundsOfAll } from '@/core/document/bounds';
import type { Id, LengthUnit, TrackDocument } from '@/core/document/types';
import * as B from '@/core/geometry/bounds';
import { formatLength } from '@/core/units';
import { onOtherTabs } from '@/storage/channel';
import { deletePart, listParts, savePart } from '@/storage/parts';
import { say } from '@/ui/messages';
import { textOf } from './autosave';

export const useParts = create<{ readonly list: readonly TrackDocument[] }>(() => ({ list: [] }));

const refresh = async (): Promise<void> => useParts.setState({ list: await listParts() });

/** Does something with the stored parts and brings the list up to date. False when it did not work, and then a message says why. */
async function change(action: () => Promise<void>): Promise<boolean> {
  try {
    await action();
    await refresh();
    return true;
  } catch (error) {
    say(textOf(error), 'bad');
    return false;
  }
}

export const keepPart = (part: TrackDocument): Promise<boolean> => change(() => savePart(part));
export const dropPart = (id: Id): Promise<boolean> => change(() => deletePart(id));

/** "900 mm × 400 mm" */
export function sizeOf(part: TrackDocument, unit: LengthUnit): string {
  const box = boundsOfAll(part);
  return `${formatLength(B.width(box), unit)} × ${formatLength(B.height(box), unit)}`;
}

export function startParts(): () => void {
  // Where this browser cannot store anything, saving the track says so already.
  const look = () => { refresh().catch(() => undefined); };
  look();
  return onOtherTabs((m) => { if (m.type === 'parts' || m.type === 'cleared') look(); });
}
