import { Handle, type Node, type NodeProps, Position } from '@xyflow/react';
import { type MouseEvent, memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import TruncatedText from '@/components/display/TruncatedText';
import classes from '@/pages/erd/components/ErdCanvas.module.css';
import { useFkPickerContext } from '@/pages/erd/hooks/useFkPicker';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { type ErdTable, erdHandleId } from '@/pages/erd/utils/erdGraph';

export type ErdNode = Node<{ table: ErdTable }, 'table'>;

/** Một bảng trên sơ đồ. Kích thước phải khớp `erdNodeSize` (rộng 16rem, header 2rem, mỗi cột 1.5rem). */
function ErdTableNode({ id, data: { table } }: NodeProps<ErdNode>) {
  const { t } = useTranslation('erd');
  const selected = useErdStore(s => s.tabs[s.activeTab]?.selected?.id === id);
  const { active, source, onPickColumn } = useFkPickerContext();
  // Bảng ngoài schema chỉ biết các cột được tham chiếu nên không cho chọn.
  const pickable = active && !table.ghost;
  const fullName = `${table.schema}.${table.table}`;

  const onClickColumn = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      e.stopPropagation();
      onPickColumn(id, e.currentTarget.dataset.column as string);
    },
    [onPickColumn, id]
  );

  return (
    <div
      className={classes.node}
      data-ghost={table.ghost || undefined}
      data-selected={selected || undefined}
      data-picking={pickable || undefined}
    >
      <div className={classes.nodeHeader}>
        <TruncatedText size="sm" fw={600} label={fullName}>
          {table.ghost ? fullName : table.table}
        </TruncatedText>
      </div>
      {table.columns.map(column => (
        <div
          key={column.name}
          className={classes.column}
          data-column={column.name}
          data-picked={(source?.tableId === id && source.column === column.name) || undefined}
          onClick={pickable ? onClickColumn : undefined}
        >
          <Handle
            type="target"
            id={erdHandleId(column.name, 't')}
            position={Position.Left}
            isConnectable={false}
            className={classes.handle}
          />
          <span className={classes.key} data-primary={column.pk || undefined}>
            {column.pk ? t('erd.primaryKey') : column.fk ? t('erd.foreignKey') : ''}
          </span>
          <TruncatedText size="xs" fw={column.pk ? 600 : 400} flex={1} miw={0}>
            {column.notNull ? `${column.name} *` : column.name}
          </TruncatedText>
          <TruncatedText size="xs" c="dimmed" maw="6rem" ta="right">
            {column.type}
          </TruncatedText>
          <Handle
            type="source"
            id={erdHandleId(column.name, 's')}
            position={Position.Right}
            isConnectable={false}
            className={classes.handle}
          />
        </div>
      ))}
    </div>
  );
}

export default memo(ErdTableNode);
