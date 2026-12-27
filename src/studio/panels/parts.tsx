/** Pieces that several panels are made of. */
import type { ReactNode } from 'react';
import { changeElement } from '@/core/document/edit';
import type { TrackElement } from '@/core/document/types';
import { Button } from '@/ui/Button';
import { runCommand, useCommand, type CommandId } from '../commands/table';
import { edit } from '../state/store';

/** Changes one element as one step. Repeated changes of the same field are undone together. */
export function change<T extends TrackElement>(e: T, label: string, next: Partial<T> | ((e: T) => TrackElement), merge?: string): void {
  edit(label, (doc) => changeElement(doc, e.id, (x) => (typeof next === 'function' ? next(x as T) : ({ ...x, ...next } as TrackElement))), merge ? { merge: `${e.id} ${merge}` } : {});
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
