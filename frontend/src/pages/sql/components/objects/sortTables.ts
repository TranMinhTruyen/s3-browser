import { tableKey } from '@/pages/sql/hooks/useTableStats';
import type { TableStat } from '@/pages/sql/utils/dbObjectSource';
import type { Sort } from './ObjectsTable';

const collator = new Intl.Collator(undefined, { numeric: true });

/** Sắp theo cột; giá trị thiếu luôn đứng cuối, số dòng đã đếm thay cho số ước lượng. `sort` null giữ thứ tự gốc. */
export function sortTables(tables: TableStat[], sort: Sort | null, counts: Partial<Record<string, number>>) {
  if (!sort) return tables;
  const { column, descending } = sort;
  const valueOf = (table: TableStat) => {
    if (column === 'rows') return counts[tableKey(table)] ?? table.rows;
    return column === 'size' ? table.bytes : table[column] || null;
  };
  const direction = descending ? -1 : 1;
  // Tính giá trị một lần cho mỗi bảng: tableKey trong comparator chạy n·log n lần.
  return tables
    .map(table => ({ table, value: valueOf(table) }))
    .sort(({ value: left }, { value: right }) => {
      if (left === null || right === null) return Number(left === null) - Number(right === null);
      if (typeof left === 'number') return (left - Number(right)) * direction;
      return collator.compare(left, String(right)) * direction;
    })
    .map(entry => entry.table);
}
