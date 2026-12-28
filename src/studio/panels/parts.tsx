/** Pieces that several panels are made of. */
import type { ReactNode } from 'react';
import { changeElements } from '@/core/document/edit';
import type { TrackElement } from '@/core/document/types';
import { FIX_LABEL, applyAll, canFix } from '@/core/rules/fix';
import type { Fix } from '@/core/rules/types';
import { Button } from '@/ui/Button';
import { runCommand, useCommand, type CommandId } from '../commands/table';
import { edit, useStudio } from '../state/store';

/** Changes one element, or several in the same way, as one step. Repeated changes of the same field are undone together. */
export function change<T extends TrackElement>(all: readonly T[], label: string, next: Partial<T> | ((e: T) => TrackElement), merge?: string): void {
  const ids = new Set(all.map((e) => e.id));
  const by = (e: TrackElement) => (typeof next === 'function' ? next(e as T) : ({ ...e, ...next } as TrackElement));
  edit(label, (doc) => changeElements(doc, ids, by), merge ? { merge: `${[...ids].join(' ')} ${merge}` } : {});
}

/** What all of them have, or null when they differ. */
export function same<T, V extends string | number | boolean>(all: readonly T[], read: (one: T) => V): V | null {
  const first = read(all[0]);
  const equal = (v: V) => v === first || (typeof v === 'number' && Math.abs(v - Number(first)) < 1e-6);
  return all.every((one) => equal(read(one))) ? first : null;
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="group">
      <header><h3>{title}</h3>{action}</header>
      <div className="fields">{children}</div>
    </section>
  );
}

export function CommandButton({ id, children, icon = true }: { id: CommandId; children?: ReactNode; icon?: boolean }) {
  const { enabled, label } = useCommand(id);
  return <Button small disabled={!enabled} onClick={() => runCommand(id)} className={icon ? '' : 'no-icon'}>{children ?? label}</Button>;
}

/** Repairs what a check found, all places in one step. Nothing when no repair is possible any more. */
export function Repair({ fixes }: { fixes: readonly Fix[] }) {
  const doc = useStudio((s) => s.history.present);
  const possible = fixes.filter((fix) => canFix(doc, fix));
  if (possible.length === 0) return null;
  const label = FIX_LABEL[possible[0].kind];
  return <Button small icon="fix" onClick={() => edit(label, (now) => applyAll(now, possible))}>{label}{possible.length > 1 ? ` (${possible.length})` : ''}</Button>;
}
