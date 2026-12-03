import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';
import { notifyNoBackend, truncateSql } from '@/pages/sql/utils/sqlToast';

vi.mock('sonner', () => ({ toast: { info: vi.fn(), warning: vi.fn() } }));

describe('truncateSql', () => {
  it.each([
    ['short text', 'select 1', 'select 1'],
    ['exactly the limit', 'a'.repeat(500), 'a'.repeat(500)],
    ['over the limit', 'a'.repeat(501), `${'a'.repeat(500)}…`],
  ])('%s', (_n, input, expected) => {
    expect(truncateSql(input)).toBe(expected);
  });
});

describe('notifyNoBackend', () => {
  it('shows the info toast about the missing backend', () => {
    notifyNoBackend();
    expect(toast.info).toHaveBeenCalledWith('This feature needs the database backend, which is not available yet.');
  });
});
