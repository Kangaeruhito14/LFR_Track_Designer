/** How the page writes dates and sizes. */
import { countOf, trimNumber } from '@/core/units';
import type { Amount } from '@/storage/backup';
import { BIN_DAYS } from '@/storage/tracks';

const DAY = 86_400_000;

const startOfDay = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "today, 14:05", "yesterday, 09:12", "3 Dec 2026" */
export function when(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY);
  if (days === 0 || days === 1) return `${days === 0 ? 'today' : 'yesterday'}, ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** How long a track in the bin can still be put back. */
export function timeLeft(deletedAt: string, now = new Date()): string {
  const days = Math.ceil((new Date(deletedAt).getTime() + BIN_DAYS * DAY - now.getTime()) / DAY);
  return days > 0 ? `deleted for good in ${countOf(days, 'day')}` : 'deleted for good today';
}

/** "3 tracks", "1 part", "3 tracks and 1 part" */
export const amount = ({ tracks, parts }: Amount): string =>
  [...(tracks > 0 || parts === 0 ? [countOf(tracks, 'track')] : []), ...(parts > 0 ? [countOf(parts, 'part')] : [])].join(' and ');

/** "640 kB", "3.2 MB" */
export const bytes = (n: number): string => (n < 1_000_000 ? `${Math.max(1, Math.round(n / 1000))} kB` : `${trimNumber(n / 1_000_000, 1)} MB`);
