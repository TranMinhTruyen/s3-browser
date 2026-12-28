import { describe, expect, it } from 'vitest';
import { truncateSql } from '@/pages/sql/utils/sqlToast';

describe('truncateSql', () => {
  it.each([
    ['short text', 'select 1', 'select 1'],
    ['exactly the limit', 'a'.repeat(500), 'a'.repeat(500)],
    ['over the limit', 'a'.repeat(501), `${'a'.repeat(500)}…`],
  ])('%s', (_n, input, expected) => {
    expect(truncateSql(input)).toBe(expected);
  });
});
