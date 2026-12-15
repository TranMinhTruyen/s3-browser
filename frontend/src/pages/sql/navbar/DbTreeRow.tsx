import type { FlattenedTreeNodeData } from '@mantine/core';
import { Loader, Text } from '@mantine/core';
import { ChevronRight, Database, Eye, Folder, Layers, ListTree, type LucideIcon, Table2, Zap } from 'lucide-react';
import { type MouseEvent, memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import TruncatedText from '@/components/display/TruncatedText';
import classes from '@/pages/sql/navbar/DbTreeRow.module.css';
import type { NodeKind, NodeMeta } from '@/pages/sql/utils/dbObjectSource';

/** Chiều cao node theo px ở cỡ giao diện trung bình; danh sách nhân giá trị này với tỷ lệ giao diện. */
export const NODE_HEIGHT = 28;

/** Độ thụt lề theo rem cho mỗi cấp cây và cấp đầu tiên (các hàng node nằm dưới thẻ profile). */
const INDENT = 1;
const BASE_INDENT = 0.5;

const KIND_ICON: Record<NodeKind, { Icon: LucideIcon; color: string }> = {
  database: { Icon: Database, color: 'var(--mantine-color-violet-6)' },
  schema: { Icon: Layers, color: 'var(--mantine-color-grape-6)' },
  group: { Icon: Folder, color: 'var(--mantine-color-yellow-6)' },
  table: { Icon: Table2, color: 'var(--mantine-color-blue-6)' },
  view: { Icon: Eye, color: 'var(--mantine-color-teal-6)' },
  index: { Icon: ListTree, color: 'var(--mantine-color-orange-6)' },
  trigger: { Icon: Zap, color: 'var(--mantine-color-red-6)' },
};

type DbTreeRowProps = {
  profileKey: string;
  flat: FlattenedTreeNodeData;
  selected: boolean;
  // Ba handler phải ổn định (do component cha quản lý) để memo bỏ qua các hàng không đổi.
  onToggle: (value: string) => void;
  onSelect: (value: string) => void;
  onOpenTable: (profileKey: string, database: string | null, schema: string, name: string) => void;
  onOpenDatabase: (profileKey: string, database: string) => void;
};

/**
 * Một node của cây đối tượng: độ thụt lề, chevron, biểu tượng và tên. Click chọn; click đúp mở bảng hoặc mở database.
 * Database chưa mở có biểu tượng xám, đang mở có vòng tải thay chevron.
 */
function DbTreeRow({ profileKey, flat, selected, onToggle, onSelect, onOpenTable, onOpenDatabase }: DbTreeRowProps) {
  const { t } = useTranslation('sqlNavbar');
  const { node, level, hasChildren, expanded } = flat;
  const meta = node.nodeProps as NodeMeta;
  const isDatabase = meta.kind === 'database';
  const isSchema = meta.kind === 'schema';
  const { Icon, color: kindColor } = KIND_ICON[meta.kind];
  const color = isDatabase && meta.state !== 'ready' ? 'var(--mantine-color-dimmed)' : kindColor;

  const onClickRow = useCallback(() => onSelect(node.value), [onSelect, node.value]);

  const onClickChevron = useCallback(
    (e: MouseEvent) => {
      e.stopPropagation();
      onToggle(node.value);
    },
    [onToggle, node.value]
  );

  // Bảng mở tab; database chưa mở thì mở (đang mở thì bỏ qua); node có node con đóng/mở; view, index, trigger không làm gì.
  const onDoubleClickRow = useCallback(() => {
    if (meta.kind === 'table') onOpenTable(profileKey, meta.database, meta.schema, meta.name);
    else if (isDatabase && meta.state !== 'ready') {
      if (meta.state === 'closed') onOpenDatabase(profileKey, meta.name);
    } else if (hasChildren) onToggle(node.value);
  }, [meta, isDatabase, profileKey, hasChildren, onOpenTable, onOpenDatabase, onToggle, node.value]);

  return (
    <div
      className={classes.row}
      data-selected={selected || undefined}
      data-profile-key={isSchema || (isDatabase && !meta.leaf) ? profileKey : undefined}
      data-database={isDatabase && !meta.leaf ? meta.name : undefined}
      data-schema={isSchema ? meta.name : undefined}
      data-schema-database={isSchema ? (meta.database ?? '') : undefined}
      style={{ paddingLeft: `${BASE_INDENT + (level - 1) * INDENT}rem` }}
      onClick={onClickRow}
      onDoubleClick={onDoubleClickRow}
    >
      <span className={classes.chevron} onClick={hasChildren ? onClickChevron : undefined}>
        {meta.state === 'loading' ? (
          <Loader size="0.75rem" />
        ) : hasChildren ? (
          <ChevronRight size="1rem" className={`${classes.chevronIcon} ${expanded ? classes.chevronOpen : ''}`} />
        ) : null}
      </span>
      <Icon size="1rem" color={color} className={classes.icon} />
      <TruncatedText size="sm">
        {meta.kind === 'group' ? t(`tree.${meta.name}`) : (meta.label ?? meta.name)}
      </TruncatedText>
    </div>
  );
}

export default memo(DbTreeRow);

const STATUS_KEY = { loading: 'loading', error: 'loadError', empty: 'empty' } as const;

type DbTreeStatusRowProps = {
  status: 'loading' | 'error' | 'empty';
};

/** Dòng dưới thẻ profile khi cây đang tải, tải thất bại hoặc không có đối tượng. */
export const DbTreeStatusRow = memo(function DbTreeStatusRow({ status }: DbTreeStatusRowProps) {
  const { t } = useTranslation('sqlNavbar');
  return (
    <div className={classes.status} style={{ paddingLeft: `${BASE_INDENT + INDENT}rem` }}>
      {status === 'loading' ? <Loader size="xs" /> : null}
      <Text size="sm" c="dimmed">
        {t(`tree.${STATUS_KEY[status]}`)}
      </Text>
    </div>
  );
});
