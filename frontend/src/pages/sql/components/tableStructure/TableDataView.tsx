import { Center, Group, Loader, Stack, Text, Tooltip } from '@mantine/core';
import { Check, ChevronsLeftRight, Plus, RefreshCw, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { type ChangeEvent, memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { sqlDateTimeTarget } from '@/common/utils/dateTimeValue';
import Button from '@/components/buttons/Button';
import DataGrid, { type DataGridHandle } from '@/components/display/dataGrid/DataGrid';
import { type GridEdit, type GridPicker, isAllDeletedLoaded } from '@/components/display/dataGrid/useGridEdit';
import MongoDocumentView from '@/components/display/mongoView/MongoDocumentView';
import CheckBoxInput from '@/components/inputs/CheckBoxInput';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import { showDateTimePickerModal } from '@/components/modals/lazyModals';
import { useTableEdits } from '@/pages/sql/hooks/useTableEdits';
import { useTableRows } from '@/pages/sql/hooks/useTableRows';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { setTableDirty } from '@/pages/sql/utils/dirtyTables';
import { commitTableChanges, toCommitInput } from '@/pages/sql/utils/tableCommit';

type TableDataViewProps = {
  tabId: string;
  profileId: string;
  database: string | null;
  schema: string;
  table: string;
};

/**
 * Các hàng của bảng trong grid có thể chỉnh sửa; tải trang tiếp theo khi cuộn gần cuối. Thay đổi, hàng mới
 * và hàng bị xóa vẫn ở trạng thái chờ (Rollback loại bỏ chúng, Commit ghi chúng lên backend).
 * Collection MongoDB dùng `MongoDocumentView` (Grid/Tree/JSON) với cùng trạng thái sửa, mỗi document là một "hàng" một cột.
 */
function TableDataView({ tabId, profileId, database, schema, table }: TableDataViewProps) {
  const { t, i18n } = useTranslation('tableStructure');
  // Collection MongoDB: document hiện ở Grid/Tree/JSON, sửa dùng chung trạng thái chờ với bảng SQL.
  const provider = useDbProfileStore(s => s.dbProfiles[profileId]?.provider ?? '');
  const isMongo = provider === 'mongodb';
  const {
    columns,
    columnTypes,
    rows,
    hasMore,
    loading,
    loadingMore,
    fetchAll,
    loadMore,
    setFetchAllRows,
    refresh,
    resetKey,
  } = useTableRows(tabId, profileId, database, schema, table);
  const { edits, changedCount, addRow, setCell, setCells, setCellValues, toggleDeleteRows, rollback, getChangeSet } =
    useTableEdits(rows, columns, resetKey);
  const readOnly = useDbProfileStore(s => s.dbProfiles[profileId]?.config.readOnly === true);
  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const [committing, setCommitting] = useState(false);
  const commitAbortRef = useRef<AbortController | null>(null);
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
  // Nút chọn ngày giờ: cột nào có nút chỉ phụ thuộc kiểu cột (Q62=B), tính một lần theo cột. Mongo: không cột nào khớp.
  const targets = useMemo(() => columnTypes.map(type => sqlDateTimeTarget(provider, type)), [provider, columnTypes]);
  const canPick = useCallback((_row: number, col: number) => targets[col] != null, [targets]);
  const onPick = useCallback(
    (row: number, col: number, text: string) => {
      const target = targets[col];
      if (!target) return;
      void showDateTimePickerModal({ target, text }).then(value => {
        if (typeof value === 'string') setCell(row, col, value);
      });
    },
    [targets, setCell]
  );
  const picker = useMemo((): GridPicker => ({ label: t('edit.pickDateTime'), canPick, onPick }), [t, canPick, onPick]);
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
      picker,
    }),
    [edits, labels, setCell, setCells, toggleDeleteRows, picker]
  );

  // Document Mongo nằm ở cột 0 của mỗi hàng.
  const onSetDocs = useCallback(
    (values: ReadonlyMap<number, string | null>) => setCellValues(values, 0),
    [setCellValues]
  );

  const fetchAllId = useId();
  const fetchAllDisabled = committing || (!fetchAll && (!hasMore || loadingMore));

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

  // Huỷ lời gọi Commit đang chạy khi đóng tab.
  useEffect(() => () => commitAbortRef.current?.abort(), []);

  /** Ghi các thay đổi đang chờ; xong (hoặc MongoDB standalone đã ghi một phần) thì bỏ chúng và nạp lại. */
  const onClickCommit = useCallback(async () => {
    const cs = getChangeSet();
    const deletes = cs.deletes.length;
    const total = cs.updates.length + cs.inserts.length + deletes;
    if (
      deletes > 0 &&
      !(await ConfirmModal.show({ type: 'warning', confirmCode: 'C000018', params: { total, count: deletes } }))
    )
      return;
    const controller = new AbortController();
    commitAbortRef.current = controller;
    setCommitting(true);
    const { ok, applied } = await commitTableChanges(
      toCommitInput({ tabId, profileId, database, schema, table }, columns, cs),
      controller.signal
    );
    if (controller.signal.aborted) return;
    if (ok || (isMongo && applied > 0)) {
      rollback();
      setSelectedRows([]);
      refresh();
    }
    setCommitting(false);
  }, [getChangeSet, tabId, profileId, database, schema, table, columns, isMongo, rollback, refresh]);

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
        <Button
          size="xs"
          color="gray"
          leftSection={<RefreshCw size="1rem" />}
          disabled={committing}
          onClick={onClickRefresh}
        >
          {t('edit.refresh')}
        </Button>
        <Button size="xs" leftSection={<Plus size="1rem" />} disabled={committing} onClick={addRow}>
          {t('edit.addRow')}
        </Button>
        <Button
          size="xs"
          color="red"
          leftSection={restore ? <RotateCcw size="1rem" /> : <Trash2 size="1rem" />}
          disabled={selectedRows.length === 0 || committing}
          onClick={onClickDelete}
        >
          {restore ? t('edit.restoreRow') : t('edit.deleteRow')}
        </Button>
        {/* The span receives the hover: a disabled button sends no mouse events to the tooltip. */}
        <Tooltip label={t('edit.commitReadOnly')} openDelay={300} disabled={!readOnly}>
          <span style={{ display: 'inline-flex' }}>
            <Button
              size="xs"
              leftSection={<Check size="1rem" />}
              disabled={!dirty || readOnly || committing || loadingMore}
              loading={committing}
              onClick={onClickCommit}
            >
              {t('edit.commit')}
            </Button>
          </span>
        </Tooltip>
        <Button
          size="xs"
          color="gray"
          leftSection={<Undo2 size="1rem" />}
          disabled={!dirty || committing}
          onClick={rollback}
        >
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
      {/* `inert` khoá chuột và bàn phím của lưới trong lúc Commit mà không đổi dữ liệu đang hiện. */}
      <div style={{ flex: 1, minHeight: 0 }} inert={committing}>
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
