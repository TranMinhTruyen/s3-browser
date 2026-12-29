import { UnstyledButton } from '@mantine/core';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp } from 'lucide-react';
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useRemeasureOnScale, useUiScale } from '@/common/hooks/useUiScale';
import TruncatedText from '@/components/display/TruncatedText';
import { tableKey } from '@/pages/sql/hooks/useTableStats';
import type { TableStat } from '@/pages/sql/utils/dbObjectSource';
import ObjectRow, { type ColumnId } from './ObjectRow';
import classes from './Objects.module.css';

export type Sort = { column: ColumnId; descending: boolean };

/** Chiều cao hàng (px) ở cỡ giao diện trung bình. */
const ROW_HEIGHT = 32;

const COLUMNS = {
  name: { label: 'objects.name', min: 10, track: 'minmax(10rem, 2fr)' },
  schema: { label: 'objects.schema', min: 6, track: 'minmax(6rem, 1fr)' },
  rows: { label: 'objects.rows', min: 7, track: '7rem' },
  size: { label: 'objects.size', min: 7, track: '7rem' },
  comment: { label: 'objects.comment', min: 8, track: 'minmax(8rem, 3fr)' },
} as const;

type ObjectsTableProps = {
  columns: ColumnId[];
  tables: TableStat[];
  sort: Sort | null;
  onSort: (column: ColumnId) => void;
  counts: Partial<Record<string, number>>;
  counting: string | null;
  onOpen: (table: TableStat) => void;
  onToggleCount: (table: TableStat) => void;
};

type HeaderCellProps = { column: ColumnId; sort: Sort | null; onSort: (column: ColumnId) => void };

function HeaderCell({ column, sort, onSort }: HeaderCellProps) {
  const { t } = useTranslation('sqlTab');
  const onClick = useCallback(() => onSort(column), [onSort, column]);
  const sorted = sort?.column === column ? sort : null;
  const direction = sorted?.descending ? 'descending' : 'ascending';
  const Icon = sorted?.descending ? ArrowDown : ArrowUp;
  return (
    <div role="columnheader" tabIndex={-1} aria-sort={sorted ? direction : 'none'} className={classes.cell}>
      <UnstyledButton className={classes.sort} onClick={onClick}>
        <TruncatedText size="sm" fw={600}>
          {t(COLUMNS[column].label)}
        </TruncatedText>
        {sorted && <Icon size="1em" aria-hidden />}
      </UnstyledButton>
    </div>
  );
}

/** Lưới ảo của các bảng: tiêu đề sắp xếp được, chọn bằng chuột hoặc phím mũi tên, mở bằng double click hoặc Enter. */
function ObjectsTable({ columns, tables, sort, onSort, counts, counting, onOpen, onToggleCount }: ObjectsTableProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const scale = useUiScale();
  const height = Math.round(ROW_HEIGHT * scale);
  const scrollRef = useRef<HTMLDivElement>(null);
  const keys = useMemo(() => tables.map(tableKey), [tables]);
  // Virtualizer đo lại toàn bộ danh sách khi tham chiếu hàm này đổi.
  const getItemKey = useCallback((index: number) => keys[index], [keys]);
  // React Compiler đang tắt nên quy tắc lint chỉ dành cho compiler này không áp dụng.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: tables.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => height,
    getItemKey,
    // Tiêu đề dính nằm trong cùng vùng cuộn, trên các hàng.
    scrollMargin: height,
    scrollPaddingStart: height,
    overscan: 10,
  });
  useRemeasureOnScale(virtualizer, scale);

  const onSelect = useCallback((table: TableStat) => setSelected(tableKey(table)), []);

  // Hàng được click bị gỡ khi cuộn xa, kể cả bằng con lăn: lưới giữ focus thay hàng.
  const onClick = useCallback((e: MouseEvent<HTMLDivElement>) => {
    if (!(e.target as HTMLElement).closest('button')) scrollRef.current?.focus({ preventScroll: true });
  }, []);

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      // Phím trên nút trong hàng thuộc về nút đó.
      if ((e.target as HTMLElement).closest('button')) return;
      const index = selected === null ? -1 : keys.indexOf(selected);
      if (e.key === 'Enter' && index >= 0) onOpen(tables[index]);
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      // Focus có thể đang ở một hàng (vd. bấm chuột phải), hàng bị gỡ khi cuộn xa; đưa focus về lưới.
      scrollRef.current?.focus({ preventScroll: true });
      const next = Math.max(0, Math.min(tables.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)));
      setSelected(keys[next]);
      virtualizer.scrollToIndex(next);
    },
    [tables, keys, selected, onOpen, virtualizer]
  );

  const style = {
    '--objects-columns': columns.map(column => COLUMNS[column].track).join(' '),
  } as CSSProperties;
  const minWidth = `${columns.reduce((sum, column) => sum + COLUMNS[column].min, 0)}rem`;

  return (
    <div
      role="grid"
      tabIndex={0}
      ref={scrollRef}
      className={classes.scroller}
      style={style}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      <div style={{ minWidth }}>
        <div role="row" tabIndex={-1} className={`${classes.row} ${classes.header}`} style={{ height }}>
          {columns.map(column => (
            <HeaderCell key={column} column={column} sort={sort} onSort={onSort} />
          ))}
        </div>
        <div className={classes.body} style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map(item => {
            const table = tables[item.index];
            const key = keys[item.index];
            return (
              <ObjectRow
                key={item.key}
                table={table}
                columns={columns}
                count={counts[key]}
                counting={counting === key}
                selected={selected === key}
                height={height}
                top={item.start - height}
                onSelect={onSelect}
                onOpen={onOpen}
                onToggleCount={onToggleCount}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
export default memo(ObjectsTable);
