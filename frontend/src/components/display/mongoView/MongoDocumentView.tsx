import { Group, Stack } from '@mantine/core';
import { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { GridEdit } from '@/components/display/dataGrid/useGridEdit';
import JsonDocumentList from '@/components/display/jsonList/JsonDocumentList';
import MongoGrid from '@/components/display/mongoView/MongoGrid';
import MongoTree from '@/components/display/mongoView/MongoTree';
import type { MongoEditError } from '@/components/display/mongoView/mongoValue';
import { useMongoDocs } from '@/components/display/mongoView/useMongoDocs';
import SegmentedControl from '@/components/inputs/SegmentedControl';

type Mode = 'grid' | 'tree' | 'json';

/** Giá trị người dùng nhập có thể rất dài: chỉ đưa phần đầu vào thông báo. */
const MAX_MESSAGE_CHARS = 50;
const shorten = (text: string) => (text.length > MAX_MESSAGE_CHARS ? `${text.slice(0, MAX_MESSAGE_CHARS)}…` : text);

/** Bản sao của `set` với `id` được thêm hoặc bỏ. */
const toggled = (set: ReadonlySet<string>, id: string) => {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
};

type MongoDocumentViewProps = {
  /** Mỗi hàng là một document ở cột đầu tiên. */
  rows: (string | null)[][];
  nullText: string;
  copyLabels: { copy: string; copyWithHeaders: string };
  hasMore?: boolean;
  loading?: boolean;
  onEndReached?: () => void;
  /** Cho phép sửa ở Grid/Tree (tab Data); không có thì chỉ xem (kết quả tab SQL). */
  edit?: GridEdit;
  /** Ghi document của nhiều hàng bằng một lần cập nhật (thao tác hàng loạt); cần cùng với `edit`. */
  onSetDocs?: (values: ReadonlyMap<number, string | null>) => void;
};

/** Document MongoDB ở ba chế độ Grid (mặc định), Tree và JSON; nút chuyển ở góc dưới phải. */
function MongoDocumentView({
  rows,
  nullText,
  copyLabels,
  hasMore,
  loading,
  onEndReached,
  edit,
  onSetDocs,
}: MongoDocumentViewProps) {
  const { t } = useTranslation('tableStructure');
  const [mode, setMode] = useState<Mode>('grid');
  // Giữ khi đổi chế độ; mất khi view unmount.
  const [gridExpanded, setGridExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [treeExpanded, setTreeExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const docs = useMongoDocs({ rows, edit, onSetDocs });

  const gridLabels = useMemo(
    () => ({
      documentSummary: (count: number) => t('mongo.documentSummary', { count }),
      arraySummary: (count: number) => t('mongo.arraySummary', { count }),
      expand: t('mongo.expand'),
      collapse: t('mongo.collapse'),
      deleteField: t('mongo.deleteField'),
    }),
    [t]
  );
  const treeLabels = useMemo(
    () => ({
      documentSummary: gridLabels.documentSummary,
      arraySummary: gridLabels.arraySummary,
      tree: t('mongo.view.tree'),
      addField: t('mongo.addField'),
      deleteField: gridLabels.deleteField,
      fieldName: t('mongo.fieldName'),
      fieldValue: t('mongo.fieldValue'),
      fieldType: t('mongo.fieldType'),
      cancel: t('mongo.cancel'),
    }),
    [t, gridLabels]
  );
  const modes = useMemo(
    () => [
      { value: 'grid', label: t('mongo.view.grid') },
      { value: 'tree', label: t('mongo.view.tree') },
      { value: 'json', label: t('mongo.view.json') },
    ],
    [t]
  );

  const onEditError = useCallback(
    (error: MongoEditError) => {
      if (error.kind === 'value') {
        toast.warning(t('mongo.invalidValue', { value: shorten(error.value), type: error.type }));
      } else if (error.kind === 'name') {
        toast.warning(t('mongo.invalidFieldName'));
      } else {
        toast.warning(t('mongo.fieldExists', { name: shorten(error.name) }));
      }
    },
    [t]
  );

  const onToggleColumn = useCallback((id: string) => setGridExpanded(prev => toggled(prev, id)), []);
  const onToggleNode = useCallback((id: string) => setTreeExpanded(prev => toggled(prev, id)), []);

  const onChangeMode = useCallback(
    (value: string) => {
      setMode(value as Mode);
      edit?.onSelectionChange([]);
    },
    [edit]
  );

  return (
    <Stack gap={0} h="100%">
      <div style={{ flex: 1, minHeight: 0 }}>
        {mode === 'grid' ? (
          <MongoGrid
            docs={docs}
            nullText={nullText}
            copyLabels={copyLabels}
            labels={gridLabels}
            expanded={gridExpanded}
            onToggleColumn={onToggleColumn}
            hasMore={hasMore}
            loading={loading}
            onEndReached={onEndReached}
            edit={edit}
            onEditError={onEditError}
          />
        ) : mode === 'tree' ? (
          <MongoTree
            docs={docs}
            nullText={nullText}
            labels={treeLabels}
            expanded={treeExpanded}
            onToggleNode={onToggleNode}
            hasMore={hasMore}
            loading={loading}
            onEndReached={onEndReached}
            edit={edit}
            onEditError={onEditError}
          />
        ) : (
          <div data-mongo-view="json" style={{ height: '100%' }}>
            <JsonDocumentList
              rows={rows}
              nullText={nullText}
              hasMore={hasMore}
              loading={loading}
              onEndReached={onEndReached}
              edit={edit}
            />
          </div>
        )}
      </div>
      <Group
        justify="flex-end"
        p="0.25rem"
        style={{ flexShrink: 0, borderTop: '1px solid var(--mantine-color-default-border)' }}
      >
        <div data-mongo-switch>
          <SegmentedControl
            size="xs"
            aria-label={t('mongo.view.label')}
            data={modes}
            value={mode}
            onChange={onChangeMode}
          />
        </div>
      </Group>
    </Stack>
  );
}
export default memo(MongoDocumentView);
