import { Group, Loader, Text, Tooltip } from '@mantine/core';
import { Sigma } from 'lucide-react';
import { type MouseEvent, memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { formatFileSize } from '@/common/utils/stringUtils';
import ActionIcon from '@/components/buttons/ActionIcon';
import TruncatedText from '@/components/display/TruncatedText';
import type { TableStat } from '@/pages/sql/utils/dbObjectSource';
import classes from './Objects.module.css';

export type ColumnId = 'name' | 'schema' | 'rows' | 'size' | 'comment';

type ObjectRowProps = {
  table: TableStat;
  columns: ColumnId[];
  /** Số dòng đã đếm chính xác; undefined thì hiện số ước lượng. */
  count: number | undefined;
  counting: boolean;
  selected: boolean;
  height: number;
  top: number;
  onSelect: (table: TableStat) => void;
  onOpen: (table: TableStat) => void;
  onToggleCount: (table: TableStat) => void;
};

const stopPropagation = (e: MouseEvent) => e.stopPropagation();

type RowsCellProps = Pick<ObjectRowProps, 'table' | 'count' | 'counting' | 'onToggleCount'>;

function RowsCell({ table, count, counting, onToggleCount }: RowsCellProps) {
  const { t } = useTranslation('sqlTab');
  const onClickCount = useCallback(() => onToggleCount(table), [onToggleCount, table]);
  const value = <Text size="sm">{(count ?? table.rows)?.toLocaleString() ?? '—'}</Text>;
  return (
    <Group gap="0.25rem" wrap="nowrap" justify="space-between">
      {count === undefined ? value : <Tooltip label={t('objects.exact')}>{value}</Tooltip>}
      <ActionIcon
        size="sm"
        tooltip={t(counting ? 'objects.counting' : 'objects.count')}
        onClick={onClickCount}
        onDoubleClick={stopPropagation}
      >
        {counting ? <Loader size="0.75rem" /> : <Sigma />}
      </ActionIcon>
    </Group>
  );
}

function ObjectRow(props: ObjectRowProps) {
  const { table, columns, selected, height, top, onSelect, onOpen } = props;
  const onClickRow = useCallback(() => onSelect(table), [onSelect, table]);
  const onDoubleClickRow = useCallback(() => onOpen(table), [onOpen, table]);

  return (
    <div
      role="row"
      tabIndex={-1}
      aria-selected={selected}
      data-selected={selected || undefined}
      className={`${classes.row} ${classes.item}`}
      style={{ height, transform: `translateY(${top}px)` }}
      onClick={onClickRow}
      onDoubleClick={onDoubleClickRow}
    >
      {columns.map(column => (
        <div role="gridcell" key={column} className={classes.cell}>
          {column === 'rows' && <RowsCell {...props} />}
          {column === 'size' && <Text size="sm">{table.bytes === null ? '—' : formatFileSize(table.bytes)}</Text>}
          {column !== 'rows' && column !== 'size' && <TruncatedText size="sm">{table[column] || '—'}</TruncatedText>}
        </div>
      ))}
    </div>
  );
}
export default memo(ObjectRow);
