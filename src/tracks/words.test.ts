import { describe, expect, it } from 'vitest';
import { amount, bytes, timeLeft, when } from './words';

const now = new Date(2026, 11, 28, 0, 30);

describe('when', () => {
  it('counts days by the calendar, not by hours', () => {
    expect(when(new Date(2026, 11, 28, 0, 5).toISOString(), now)).toMatch(/^today, /);
    expect(when(new Date(2026, 11, 27, 23, 55).toISOString(), now)).toMatch(/^yesterday, /);
    expect(when(new Date(2026, 11, 26, 23, 55).toISOString(), now)).toContain('2026');
  });
  it('says nothing about a date it cannot read', () => expect(when('soon', now)).toBe(''));
});

describe('timeLeft', () => {
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  it('counts down to the day the bin forgets', () => {
    expect(timeLeft(ago(0), now)).toBe('deleted for good in 30 days');
    expect(timeLeft(ago(28.5), now)).toBe('deleted for good in 2 days');
    expect(timeLeft(ago(29.5), now)).toBe('deleted for good in 1 day');
    expect(timeLeft(ago(31), now)).toBe('deleted for good today');
  });
});

describe('amount', () => {
  it.each([[3, 0, '3 tracks'], [1, 1, '1 track and 1 part'], [0, 2, '2 parts'], [0, 0, '0 tracks']])('%d and %d are %s', (tracks, parts, text) => expect(amount({ tracks, parts })).toBe(text));
});

describe('bytes', () => {
  it.each([[0, '1 kB'], [640_000, '640 kB'], [3_240_000, '3.2 MB']])('%d is %s', (n, text) => expect(bytes(n)).toBe(text));
});
