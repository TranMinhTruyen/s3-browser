import { Center, Group, Loader, Stack, Text, Tooltip } from '@mantine/core';
import { Check, ChevronsLeftRight, Plus, RefreshCw, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { type ChangeEvent, memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '@/components/buttons/Button';
import DataGrid, { type DataGridHandle } from '@/components/display/dataGrid/DataGrid';
import { type GridEdit, isAllDeletedLoaded } from '@/components/display/dataGrid/useGridEdit';
import MongoDocumentView from '@/components/display/mongoView/MongoDocumentView';
import CheckBoxInput from '@/components/inputs/CheckBoxInput';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import { useTableEdits } from '@/pages/sql/hooks/useTableEdits';
import { useTableRows } from '@/pages/sql/hooks/useTableRows';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { setTableDirty } from '@/pages/sql/utils/dirtyTables';

type TableDataViewProps = {
  tabId: string;
  profileId: string;
  database: string | null;
  schema: string;
  table: string;
};

/**
 * Các hàng của bảng trong grid có thể chỉnh sửa; tải trang tiếp theo khi cuộn gần cuối. Thay đổi, hàng mới
 * và hàng bị xóa vẫn ở trạng thái chờ (Rollback loại bỏ chúng); Commit bị tắt cho đến khi backend hỗ trợ ghi dữ liệu.
 * Collection MongoDB dùng `MongoDocumentView` (Grid/Tree/JSON) với cùng trạng thái sửa, mỗi document là một "hàng" một cột.
 */
function TableDataView({ tabId, profileId, database, schema, table }: TableDataViewProps) {
  const { t, i18n } = useTranslation('tableStructure');
  // Collection MongoDB: document hiện ở Grid/Tree/JSON, sửa dùng chung trạng thái chờ với bảng SQL.
  const isMongo = useDbProfileStore(s => s.dbProfiles[profileId]?.provider === 'mongodb');
  const { columns, rows, hasMore, loading, loadingMore, fetchAll, loadMore, setFetchAllRows, refresh, resetKey } =
    useTableRows(tabId, profileId, database, schema, table);
  const { edits, changedCount, addRow, setCell, setCells, setCellValues, toggleDeleteRows, rollback } = useTableEdits(
    rows,
    columns,
    resetKey
  );
  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const gridRef = useRef<DataGridHandle>(null);

  // Khi còn thay đổi đang chờ, đóng tab sẽ yêu cầu xác nhận.
  const dirty = changedCount > 0;
  useEffect(() => {
    setTableDirty(tabId, dirty);
    return () => setTableDirty(tabId, false);
  }, [tabId, dirty]);

  const newCount = edits.newRows.length;
  // Nút xóa sẽ khôi phục hàng nếu mọi hàng được chọn đều là hàng đã tải và đang bị xóa.
  const restore = isAllDeletedLoaded(selectedRows, newCount, edits.deleted);

  const labels = useMemo(
    () => ({
      setNull: t('edit.setNull'),
      deleteRows: t('edit.deleteRow'),
      restoreRows: t('edit.restoreRow'),
      rowNew: t('edit.rowNew'),
      rowEdited: t('edit.rowEdited'),
      rowDeleted: t('edit.rowDeleted'),
    }),
    [t]
  );
  const copyLabels = useMemo(() => ({ copy: t('edit.copy'), copyWithHeaders: t('edit.copyWithHeaders') }), [t]);
  const edit = useMemo(
    (): GridEdit => ({
      newRows: edits.newRows,
      edited: edits.edited,
      deleted: edits.deleted,
      labels,
      onSetCell: setCell,
      onSetCells: setCells,
      onToggleDeleteRows: toggleDeleteRows,
      onSelectionChange: setSelectedRows,
    }),
    [edits, labels, setCell, setCells, toggleDeleteRows]
  );

  // Document Mongo nằm ở cột 0 của mỗi hàng.
  const onSetDocs = useCallback(
    (values: ReadonlyMap<number, string | null>) => setCellValues(values, 0),
    [setCellValues]
  );

  const fetchAllId = useId();
  const fetchAllDisabled = !fetchAll && (!hasMore || loadingMore);

  const onClickFitColumns = useCallback(() => gridRef.current?.fitColumns(), []);
  const onChangeFetchAll = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => setFetchAllRows(e.currentTarget.checked),
    [setFetchAllRows]
  );
  /** Tải lại trang đầu; sau khi xác nhận, các thay đổi đang chờ cũng bị xóa. */
  const onClickRefresh = useCallback(async () => {
    if (dirty && !(await ConfirmModal.show({ type: 'warning', confirmCode: 'C000014', params: { table } }))) return;
    rollback();
    setSelectedRows([]);
    refresh();
  }, [dirty, table, rollback, refresh]);
  const onClickDelete = useCallback(() => toggleDeleteRows(selectedRows), [toggleDeleteRows, selectedRows]);

  if (loading) {
    return (
      <Center h="100%">
        <Loader size="sm" />
      </Center>
    );
  }

  return (
    <Stack gap={0} h="100%">
      <Group
        gap="0.25rem"
        p="0.25rem"
        style={{ flexShrink: 0, borderBottom: '1px solid var(--mantine-color-default-border)' }}
      >
        <Button size="xs" color="gray" leftSection={<RefreshCw size="1rem" />} onClick={onClickRefresh}>
          {t('edit.refresh')}
        </Button>
        <Button size="xs" leftSection={<Plus size="1rem" />} onClick={addRow}>
          {t('edit.addRow')}
        </Button>
        <Button
          size="xs"
          color="red"
          leftSection={restore ? <RotateCcw size="1rem" /> : <Trash2 size="1rem" />}
          disabled={selectedRows.length === 0}
          onClick={onClickDelete}
        >
          {restore ? t('edit.restoreRow') : t('edit.deleteRow')}
        </Button>
        {/* The span receives the hover: a disabled button sends no mouse events to the tooltip. */}
        <Tooltip label={t('edit.commitUnsupported')} openDelay={300}>
          <span style={{ display: 'inline-flex' }}>
            <Button size="xs" leftSection={<Check size="1rem" />} disabled>
              {t('edit.commit')}
            </Button>
          </span>
        </Tooltip>
        <Button size="xs" color="gray" leftSection={<Undo2 size="1rem" />} disabled={!dirty} onClick={rollback}>
          {t('edit.rollback')}
        </Button>
        {isMongo ? null : (
          <Button
            size="xs"
            color="gray"
            leftSection={<ChevronsLeftRight size="1rem" />}
            disabled={columns.length === 0 || rows.length === 0}
            onClick={onClickFitColumns}
          >
            {t('edit.fitColumns')}
          </Button>
        )}
        <Text size="xs" c="dimmed" ml="0.25rem">
          {t('edit.changedRows', { total: changedCount })}
        </Text>
        {/* Rows already loaded stay in the grid; the checkbox is only live while there is more to read or a read runs. */}
        <Group gap="0.5rem" ml="auto" pr="0.5rem" wrap="nowrap">
          <Text size="xs" c="dimmed">
            {t('loadedRows', { total: rows.length.toLocaleString(i18n.language) })}
          </Text>
          {fetchAll && loadingMore ? <Loader size="1rem" /> : null}
          {/* The label is a Text like the row count, so both texts line up (the Mantine label sits differently). */}
          <Group gap="0.375rem" wrap="nowrap">
            <CheckBoxInput
              id={fetchAllId}
              size="xs"
              checked={fetchAll}
              disabled={fetchAllDisabled}
              onChange={onChangeFetchAll}
            />
            <Text
              component="label"
              htmlFor={fetchAllId}
              size="xs"
              c="dimmed"
              style={{ cursor: fetchAllDisabled ? 'not-allowed' : 'pointer' }}
            >
              {t('fetchAll')}
            </Text>
          </Group>
        </Group>
      </Group>
      <div style={{ flex: 1, minHeight: 0 }}>
        {isMongo ? (
          <MongoDocumentView
            rows={rows}
            nullText={t('nullValue')}
            copyLabels={copyLabels}
            hasMore={hasMore}
            loading={loadingMore}
            onEndReached={loadMore}
            edit={edit}
            onSetDocs={onSetDocs}
          />
        ) : (
          <DataGrid
            ref={gridRef}
            columns={columns}
            rows={rows}
            nullText={t('nullValue')}
            copyLabels={copyLabels}
            hasMore={hasMore}
            loading={loadingMore}
            onEndReached={loadMore}
            edit={edit}
          />
        )}
      </div>
      {loadingMore ? (
        <Text size="xs" c="dimmed" px="0.5rem" py="0.25rem" style={{ flexShrink: 0 }}>
          {t('loadingMore')}
        </Text>
      ) : null}
    </Stack>
  );
}

export default memo(TableDataView);
