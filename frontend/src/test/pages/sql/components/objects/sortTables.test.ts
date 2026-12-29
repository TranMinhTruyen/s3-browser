import { describe, expect, it, vi } from 'vitest';
import { sortTables } from '@/pages/sql/components/objects/sortTables';
import { tableKey } from '@/pages/sql/hooks/useTableStats';
import type { TableStat } from '@/pages/sql/utils/dbObjectSource';

const stat = (name: string, extra: Partial<TableStat> = {}): TableStat => ({
  schema: 'public',
  name,
  rows: null,
  bytes: null,
  comment: null,
  ...extra,
});

/** Thứ tự gốc: n10, n2, n1, n3. */
const TABLES = [
  stat('n10', { schema: 's2', rows: 30, bytes: 1, comment: '' }),
  stat('n2', { schema: 's10', rows: null, bytes: null, comment: 'beta' }),
  stat('n1', { schema: '', rows: 10, bytes: 300, comment: null }),
  stat('n3', { schema: 's1', rows: 20, bytes: 20, comment: 'alpha' }),
];

const names = (tables: TableStat[]) => tables.map(table => table.name);

describe('sortTables', () => {
  it('returns the original list when there is no sort', () => {
    expect(sortTables(TABLES, null, {})).toBe(TABLES);
  });

  it.each([
    ['name', ['n1', 'n2', 'n3', 'n10'], ['n10', 'n3', 'n2', 'n1']],
    // Chuỗi rỗng và null là giá trị thiếu: đứng cuối ở cả hai chiều, giữ thứ tự gốc giữa chúng.
    ['schema', ['n3', 'n10', 'n2', 'n1'], ['n2', 'n10', 'n3', 'n1']],
    ['comment', ['n3', 'n2', 'n10', 'n1'], ['n2', 'n3', 'n10', 'n1']],
    ['rows', ['n1', 'n3', 'n10', 'n2'], ['n10', 'n3', 'n1', 'n2']],
    ['size', ['n10', 'n3', 'n1', 'n2'], ['n1', 'n3', 'n10', 'n2']],
  ] as const)('sorts by %s with missing values last in both directions', (column, ascending, descending) => {
    expect(names(sortTables(TABLES, { column, descending: false }, {}))).toEqual(ascending);
    expect(names(sortTables(TABLES, { column, descending: true }, {}))).toEqual(descending);
    expect(names(TABLES)).toEqual(['n10', 'n2', 'n1', 'n3']);
  });

  it('uses the exact count instead of the estimate, including a count of zero', () => {
    const counts = { [tableKey(TABLES[0])]: 0, [tableKey(TABLES[1])]: 15 };

    expect(names(sortTables(TABLES, { column: 'rows', descending: false }, counts))).toEqual(['n10', 'n1', 'n2', 'n3']);
  });

  it('computes each table key at most once when sorting 1,000 tables by rows', () => {
    const tables = Array.from({ length: 1000 }, (_, i) => stat(`t${i}`, { rows: (i * 7919) % 1000 }));
    const stringify = vi.spyOn(JSON, 'stringify');

    const sorted = sortTables(tables, { column: 'rows', descending: false }, {});

    const calls = stringify.mock.calls.length;
    stringify.mockRestore();
    expect(calls).toBeLessThanOrEqual(1000);
    expect(sorted.map(table => table.rows)).toEqual(Array.from({ length: 1000 }, (_, i) => i));
  });
});
