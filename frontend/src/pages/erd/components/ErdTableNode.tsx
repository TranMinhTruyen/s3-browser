import { Tooltip } from '@mantine/core';
import { Handle, type Node, type NodeProps, Position, useViewportStore } from '@xyflow/react';
import { type MouseEvent, memo, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import TruncatedText from '@/components/display/TruncatedText';
import classes from '@/pages/erd/components/ErdCanvas.module.css';
import { useFkPickerContext } from '@/pages/erd/hooks/useFkPicker';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import type { ErdTable } from '@/pages/erd/utils/erdGraph';
import { DETAIL_MIN_ZOOM } from '@/pages/erd/utils/erdLayout';

export type ErdNode = Node<{ table: ErdTable }, 'table'>;

/** Một bảng trên sơ đồ. Kích thước phải khớp `erdNodeSize` (rộng 16rem, header 2rem, mỗi cột 1.5rem). */
function ErdTableNode({ id, data: { table } }: NodeProps<ErdNode>) {
  const { t } = useTranslation('erd');
  const selected = useErdStore(s => s.tabs[s.activeTab]?.selected?.id === id);
  const detailed = useViewportStore(s => s.transform[2] >= DETAIL_MIN_ZOOM);
  const { active, source, onPickColumn } = useFkPickerContext();
  // Bảng ngoài schema chỉ biết các cột được tham chiếu nên không cho chọn.
  const pickable = active && !table.ghost;
  const fullName = `${table.schema}.${table.table}`;

  // Một tooltip chung cho cả bảng: mỗi ô chữ một `TruncatedText` thì phóng to sơ đồ lớn bị khựng vài giây.
  const [tip, setTip] = useState<HTMLElement | null>(null);
  const onMouseEnterText = useCallback((e: MouseEvent<HTMLElement>) => {
    const el = e.currentTarget;
    if (el.scrollWidth > el.clientWidth) setTip(el);
  }, []);
  const onMouseLeaveText = useCallback(() => setTip(null), []);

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
      data-compact={!detailed || undefined}
      data-ghost={table.ghost || undefined}
      data-selected={selected || undefined}
      data-picking={pickable || undefined}
    >
      <div className={classes.nodeHeader}>
        <TruncatedText size="sm" fw={600} label={fullName}>
          {table.ghost ? fullName : table.table}
        </TruncatedText>
      </div>
      {detailed &&
        table.columns.map(column => (
          <div
            key={column.name}
            className={classes.column}
            data-column={column.name}
            data-picked={(source?.tableId === id && source.column === column.name) || undefined}
            onClick={pickable ? onClickColumn : undefined}
          >
            <span className={classes.key} data-primary={column.pk || undefined}>
              {column.pk ? t('erd.primaryKey') : column.fk ? t('erd.foreignKey') : ''}
            </span>
            <span
              className={classes.name}
              data-primary={column.pk || undefined}
              onMouseEnter={onMouseEnterText}
              onMouseLeave={onMouseLeaveText}
            >
              {column.notNull ? `${column.name} *` : column.name}
            </span>
            <span className={classes.type} onMouseEnter={onMouseEnterText} onMouseLeave={onMouseLeaveText}>
              {column.type}
            </span>
          </div>
        ))}
      {detailed && tip && <Tooltip label={tip.textContent} target={tip} opened withinPortal />}
      <Handle type="target" position={Position.Left} isConnectable={false} className={classes.handle} />
      <Handle type="source" position={Position.Right} isConnectable={false} className={classes.handle} />
    </div>
  );
}

export default memo(ErdTableNode);
