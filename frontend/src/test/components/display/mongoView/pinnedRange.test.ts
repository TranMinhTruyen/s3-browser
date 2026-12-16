import { describe, expect, it } from 'vitest';
import { withPinned } from '@/components/display/mongoView/pinnedRange';

const range = (startIndex: number, endIndex: number, count: number, overscan = 0) => ({
  startIndex,
  endIndex,
  overscan,
  count,
});

describe('withPinned', () => {
  it.each([
    ['no pin', range(2, 4, 100), undefined, [2, 3, 4]],
    ['pin already in range', range(2, 4, 100), 3, [2, 3, 4]],
    ['pin below the range', range(10, 12, 100), 2, [2, 10, 11, 12]],
    ['pin above the range', range(10, 12, 100), 50, [10, 11, 12, 50]],
    ['pin at 0', range(10, 11, 100), 0, [0, 10, 11]],
    ['negative pin', range(2, 4, 100), -1, [2, 3, 4]],
    ['pin equal to count', range(2, 4, 10), 10, [2, 3, 4]],
    ['pin beyond count', range(2, 4, 10), 99, [2, 3, 4]],
    ['pin at the last index', range(2, 4, 10), 9, [2, 3, 4, 9]],
  ])('%s', (_name, r, pin, expected) => {
    expect(withPinned(r, pin)).toEqual(expected);
  });

  it('keeps the overscan indexes and sorts the pin among them', () => {
    expect(withPinned(range(10, 12, 100, 2), 5)).toEqual([5, 8, 9, 10, 11, 12, 13, 14]);
  });
});
