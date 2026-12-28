import { describe, expect, it } from 'vitest';
import { type Side, placeOf } from './tips';

const ROOM = { width: 1000, height: 600 };
const TAG = { width: 100, height: 20 };
/** A button of 30 × 30. */
const at = (left: number, top: number) => ({ left, top, right: left + 30, bottom: top + 30 });

describe('where the name of an icon goes', () => {
  it.each<[Side, number, number]>([['below', 465, 337], ['above', 465, 273], ['right', 537, 305], ['left', 393, 305]])('%s', (side, x, y) => {
    expect(placeOf(at(500, 300), TAG, side, ROOM)).toEqual({ x, y });
  });

  it.each<[Side, number, number, number, number]>([
    ['below', 500, 560, 465, 533], ['above', 500, 10, 465, 47], ['right', 900, 300, 793, 305], ['left', 60, 300, 97, 305],
  ])('%s, but there is no room: on the other side', (side, left, top, x, y) => {
    expect(placeOf(at(left, top), TAG, side, ROOM)).toEqual({ x, y });
  });

  it('moves along the edge of the window instead of leaving it', () => {
    expect(placeOf(at(0, 300), TAG, 'below', ROOM)).toEqual({ x: 4, y: 337 });
    expect(placeOf(at(970, 300), TAG, 'below', ROOM)).toEqual({ x: 896, y: 337 });
    expect(placeOf(at(500, 0), TAG, 'right', ROOM)).toEqual({ x: 537, y: 5 });
    expect(placeOf(at(500, 570), { width: 100, height: 60 }, 'right', ROOM)).toEqual({ x: 537, y: 536 });
  });

  it('stays in the window when neither side has room', () => {
    expect(placeOf(at(60, 300), TAG, 'left', { width: 150, height: 600 })).toEqual({ x: 4, y: 305 });
  });
});
