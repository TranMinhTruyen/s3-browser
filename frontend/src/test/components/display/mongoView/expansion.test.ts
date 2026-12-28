import { describe, expect, it } from 'vitest';
import { COLLAPSED, EXPANDED, type Expansion, isOpen, toggle } from '@/components/display/mongoView/expansion';

const of = (all: boolean, ...ids: string[]): Expansion => ({ all, ids: new Set(ids) });

describe('expansion', () => {
  it('starts either all closed or all open, without exceptions', () => {
    expect(COLLAPSED.all).toBe(false);
    expect([...COLLAPSED.ids]).toEqual([]);
    expect(EXPANDED.all).toBe(true);
    expect([...EXPANDED.ids]).toEqual([]);
  });

  it.each([
    ['closed by default', of(false), undefined, false],
    ['opened as an exception', of(false, 'a'), undefined, true],
    ['open under expand all', of(true), undefined, true],
    ['closed as an exception under expand all', of(true, 'a'), undefined, false],
    ['not opened by expand all when auto is off', of(true), false, false],
    ['opened by hand when auto is off under expand all', of(true, 'a'), false, true],
    ['opened by hand when auto is off and all closed', of(false, 'a'), false, true],
    ['closed when auto is off and all closed', of(false), false, false],
    ['another id as exception does not count', of(true, 'b'), undefined, true],
  ])('%s', (_name, expansion, auto, open) => {
    expect(isOpen(expansion, 'a', auto)).toBe(open);
  });

  it.each([
    ['all closed', of(false, 'b')],
    ['all open', of(true, 'b')],
  ])('toggling flips one node and back without changing the others or the input (%s)', (_name, start) => {
    const before = isOpen(start, 'a');
    const once = toggle(start, 'a');
    expect(isOpen(once, 'a')).toBe(!before);
    expect(once.all).toBe(start.all);
    expect(isOpen(once, 'b')).toBe(isOpen(start, 'b'));
    expect([...start.ids]).toEqual(['b']);

    const twice = toggle(once, 'a');
    expect(isOpen(twice, 'a')).toBe(before);
    expect([...twice.ids]).toEqual(['b']);
  });

  it('never mutates the shared constants', () => {
    toggle(COLLAPSED, 'a');
    toggle(EXPANDED, 'a');
    expect(COLLAPSED.ids.size).toBe(0);
    expect(EXPANDED.ids.size).toBe(0);
  });
});
