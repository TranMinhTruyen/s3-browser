import { Menu } from '@mantine/core';
import { type Range, useVirtualizer } from '@tanstack/react-virtual';
import {
  Ban,
  ChevronDown,
  ChevronRight,
  CircleMinus,
  ClipboardList,
  Copy,
  Ellipsis,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRemeasureOnScale, useUiScale } from '@/common/hooks/useUiScale';
import { MONGO_DATE_TARGET } from '@/common/utils/dateTimeValue';
import ActionIcon from '@/components/buttons/ActionIcon';
import gridClasses from '@/components/display/dataGrid/DataGrid.module.css';
import {
  type GridEdit,
  isAllDeletedLoaded,
  keepEditorFocus,
  useGridEdit,
} from '@/components/display/dataGrid/useGridEdit';
import { type Cell, cellOf, useGridSelection } from '@/components/display/dataGrid/useGridSelection';
import { type Expansion, isOpen } from '@/components/display/mongoView/expansion';
import classes from '@/components/display/mongoView/MongoGrid.module.css';
import {
  bsonType,
  displayValue,
  getAt,
  type MongoEditError,
  sameValue,
} from '@/components/display/mongoView/mongoValue';
import { withPinned } from '@/components/display/mongoView/pinnedRange';
import type { MongoColumn, MongoDocs } from '@/components/display/mongoView/useMongoDocs';
import { showDateTimePickerModal } from '@/components/modals/lazyModals';

// Kích thước tính bằng px ở cỡ giao diện trung bình (= kích thước rem trong DataGrid.module.css nhân 16); được scale bằng `useUiScale`.
const ROW_HEIGHT = 32;
const COLUMN_WIDTH = 160;
const MIN_COLUMN_WIDTH = 48;
const INDEX_WIDTH = 56;
const HEADER_HEIGHT = 32;
/** Bắt đầu tải khi hàng cuối đang hiển thị còn cách cuối danh sách đã tải khoảng này. */
const END_THRESHOLD = 10;
/** Mỗi ô chỉ đưa tối đa số ký tự này vào DOM. */
const MAX_CELL_CHARS = 200;
/** Tooltip gốc của ô hiển thị giá trị đã cắt ở độ dài này. */
const MAX_TITLE_CHARS = 1000;

const clip = (value: string, max: number) => (value.length > max ? value.slice(0, max) : value);

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/** Không để mousedown/dblclick của nút mở rộng lan lên grid (chọn ô, kéo vùng chọn, mở editor). */
const onMouseDownToggle = (e: React.MouseEvent) => {
  e.stopPropagation();
  e.preventDefault();
};
const onDoubleClickToggle = (e: React.MouseEvent) => e.stopPropagation();

/** Expand All chỉ tự mở cột Document. */
const isColumnOpen = (expanded: Expansion, col: MongoColumn) => isOpen(expanded, col.id, col.type === 'Document');

type MongoGridProps = {
  /** Kết quả `useMongoDocs` của `MongoDocumentView`. */
  docs: MongoDocs;
  /** Nội dung hiển thị cho ô NULL (đã được dịch). */
  nullText: string;
  copyLabels: { copy: string; copyWithHeaders: string };
  labels: {
    documentSummary: (count: number) => string;
    arraySummary: (count: number) => string;
    expand: string;
    collapse: string;
    deleteField: string;
  };
  /** Cột Document/Array đang mở rộng; state ở cha để giữ khi đổi chế độ xem. */
  expanded: Expansion;
  onToggleColumn: (id: string) => void;
  hasMore?: boolean;
  loading?: boolean;
  onEndReached?: () => void;
  /** Cho phép sửa (cấp document); không có thì chỉ xem. */
  edit?: GridEdit;
  onEditError: (error: MongoEditError) => void;
};

/**
 * Lưới document MongoDB: mỗi cột là một khoá cấp 1; cột Document/Array mở rộng thành các cột con ngay sau nó. Dùng lại
 * chọn/sửa/menu của `DataGrid` (`useGridSelection`, `useGridEdit`) nhưng cột định danh bằng đường dẫn nên độ rộng theo id.
 */
function MongoGrid(props: MongoGridProps) {
  const { docs, nullText, copyLabels, labels, expanded, onToggleColumn, hasMore = false, loading = false } = props;
  const { onEndReached, edit, onEditError } = props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestedAt = useRef(-1);
  const scale = useUiScale();
  const [widths, setWidths] = useState<Record<string, number>>({});
  const drag = useRef({ id: '', startX: 0, startWidth: 0, width: 0, frame: 0 });

  const { count, newCount } = docs;
  const loadedCount = count - newCount;
  const summary = useMemo(
    () => ({ document: labels.documentSummary, array: labels.arraySummary }),
    [labels.documentSummary, labels.arraySummary]
  );

  // Cột cấp 1; cột đang mở rộng kéo theo các cột con ngay sau nó (đệ quy).
  const cols = useMemo(() => {
    const out: MongoColumn[] = [];
    const walk = (list: readonly MongoColumn[]) => {
      for (const col of list) {
        out.push(col);
        if (col.container && isColumnOpen(expanded, col)) walk(docs.childrenOf(col.path));
      }
    };
    walk(docs.childrenOf([]));
    return out;
  }, [docs, expanded]);
  const colNames = useMemo(() => cols.map(col => col.label), [cols]);
  // Thay đổi nội dung document không đổi tập cột thì không được xoá vùng chọn.
  const colsKey = useMemo(() => cols.map(col => col.id).join('\n'), [cols]);

  // Ô đang chỉnh sửa vẫn được render khi bị cuộn ra ngoài vùng hiển thị.
  const pinnedRef = useRef<Cell | null>(null);
  const extractRows = useCallback((range: Range) => withPinned(range, pinnedRef.current?.row), []);
  const extractColumns = useCallback((range: Range) => withPinned(range, pinnedRef.current?.col), []);

  // React Compiler đang tắt nên quy tắc lint chỉ dành cho compiler này không áp dụng.
  // oxlint-disable-next-line react/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => Math.round(ROW_HEIGHT * scale),
    paddingStart: HEADER_HEIGHT * scale,
    scrollPaddingStart: HEADER_HEIGHT * scale,
    rangeExtractor: extractRows,
    overscan: 5,
  });
  // oxlint-disable-next-line react/incompatible-library
  const columnVirtualizer = useVirtualizer({
    horizontal: true,
    count: cols.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: i => Math.round((widths[cols[i]?.id ?? ''] ?? COLUMN_WIDTH) * scale),
    getItemKey: i => cols[i]?.id ?? i,
    paddingStart: INDEX_WIDTH * scale,
    scrollPaddingStart: INDEX_WIDTH * scale,
    rangeExtractor: extractColumns,
    overscan: 2,
  });
  useRemeasureOnScale(rowVirtualizer, scale);
  useRemeasureOnScale(columnVirtualizer, scale);

  /** Chữ của ô: thiếu field là rỗng, Null là `null`, cột không tồn tại (collection rỗng) là rỗng. */
  const getValue = useCallback(
    (row: number, col: number): string | null => {
      const column = cols[col];
      if (!column) return '';
      const value = getAt(docs.getDoc(row), column.path);
      return value === undefined ? '' : displayValue(value, summary);
    },
    [cols, docs, summary]
  );

  const scrollToCell = useCallback(
    (row: number, col: number) => {
      rowVirtualizer.scrollToIndex(row);
      columnVirtualizer.scrollToIndex(col);
    },
    [rowVirtualizer, columnVirtualizer]
  );

  const selection = useGridSelection({
    count,
    columnCount: cols.length,
    columns: colNames,
    getValue,
    scrollRef,
    scrollToCell,
    insetX: INDEX_WIDTH * scale,
    insetY: HEADER_HEIGHT * scale,
  });

  /** Sửa ô/vùng ô thành sửa theo đường dẫn của document; cột không tồn tại thì bỏ qua. */
  const onSetCell = useCallback(
    (row: number, col: number, text: string | null) => {
      const column = cols[col];
      const error = column ? docs.apply([{ row, path: column.path }], text) : null;
      if (error) onEditError(error);
    },
    [cols, docs, onEditError]
  );
  const onSetCells = useCallback(
    (rowList: number[], colList: number[], value: string | null) => {
      const targets = rowList.flatMap(row =>
        colList.flatMap(col => (cols[col] ? [{ row, path: cols[col].path }] : []))
      );
      // Chỉ nhận null (Set NULL) hoặc '' (Delete): hai giá trị này không bao giờ sinh lỗi nhập liệu.
      docs.apply(targets, value);
    },
    [cols, docs]
  );
  /** Chỉ ô lá kiểu Date có nút chọn (Q62=B: không xét giá trị, ô Date hiện số ms vẫn mở hộp ở hiện tại). */
  const isDateCell = useCallback(
    (row: number, col: number) => {
      const column = cols[col];
      return !!column && docs.editTypeOf(row, column.path) === 'Date';
    },
    [cols, docs]
  );
  const onPickDate = useCallback(
    (row: number, col: number, text: string) => {
      const column = cols[col];
      if (!column) return;
      void showDateTimePickerModal({ target: MONGO_DATE_TARGET, text }).then(value => {
        if (typeof value !== 'string') return;
        const error = docs.apply([{ row, path: column.path }], value);
        if (error) onEditError(error);
      });
    },
    [cols, docs, onEditError]
  );
  const cellEdit = useMemo(
    (): GridEdit | undefined =>
      edit && {
        ...edit,
        onSetCell,
        onSetCells,
        picker: edit.picker && { label: edit.picker.label, canPick: isDateCell, onPick: onPickDate },
      },
    [edit, onSetCell, onSetCells, isDateCell, onPickDate]
  );

  const grid = useGridEdit({
    edit: cellEdit,
    count,
    columnCount: cols.length,
    getValue,
    scrollRef,
    pinnedRef,
    selection,
  });
  const { sel, range, menuOpen, onChangeMenu, clear } = selection;
  const { editing, editorRef, onKeyDownEditor, onInputEditor, onBlurEditor, pickable, onClickPicker } = grid;
  const pickLabel = cellEdit?.picker?.label ?? '';
  const selectedRows = useMemo(() => new Set(selection.selectedRows), [selection.selectedRows]);

  // Tập cột đổi: đo lại độ rộng và bỏ vùng chọn (chỉ số cột đã dịch chuyển).
  useEffect(() => {
    columnVirtualizer.measure();
    clear();
  }, [colsKey, columnVirtualizer, clear]);

  /** Ô sửa được khi có kiểu sửa; ô `_id`, ô Document/Array và hàng đã xoá thì không. */
  const isEditable = useCallback(
    (row: number, col: number) => {
      const column = cols[col];
      return !!column && docs.editTypeOf(row, column.path) !== null;
    },
    [cols, docs]
  );

  const onDoubleClickGrid = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const hit = cellOf(e.target);
      if (hit && hit.col >= 0 && isEditable(hit.row, hit.col)) grid.onDoubleClickGrid(e);
    },
    [grid, isEditable]
  );

  // Bộ chọn nhận key trước; phím mở editor (F2, IME, ký tự) chỉ chuyển cho editor khi ô con trỏ sửa được.
  const onKeyDownGrid = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (selection.onKeyDownGrid(e)) return;
      const cursor = selection.sel.cursor;
      const opensEditor =
        e.key === 'F2' || e.key === 'Process' || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey);
      if (opensEditor && !(cursor && isEditable(cursor.row, cursor.col))) return;
      grid.onKeyDownGrid(e);
    },
    [selection, grid, isEditable]
  );

  const onScrollGrid = useCallback(() => {
    if (menuOpen) onChangeMenu(false);
  }, [menuOpen, onChangeMenu]);

  const onPointerDownResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const id = e.currentTarget.dataset.id ?? '';
      const startWidth = widths[id] ?? COLUMN_WIDTH;
      drag.current = { id, startX: e.clientX, startWidth, width: startWidth, frame: 0 };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [widths]
  );

  const onPointerMoveResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const { clientX } = e;
      cancelAnimationFrame(drag.current.frame);
      // Tối đa một lần cập nhật trong mỗi frame.
      drag.current.frame = requestAnimationFrame(() => {
        const { id, startX, startWidth } = drag.current;
        const width = Math.max(MIN_COLUMN_WIDTH, startWidth + (clientX - startX) / scale);
        if (width === drag.current.width) return;
        drag.current.width = width;
        setWidths(prev => ({ ...prev, [id]: width }));
        // estimateSize đọc `widths`; xóa cache tại đây để lần render theo lô đo lại bằng độ rộng mới.
        columnVirtualizer.measure();
      });
    },
    [scale, columnVirtualizer]
  );

  const onClickToggle = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const id = e.currentTarget.dataset.id ?? '';
      // Nút chặn mousedown nên input đang sửa vẫn giữ focus; blur nó trước khi tập cột đổi vì useGridEdit giữ ô theo chỉ số cột.
      scrollRef.current?.focus({ preventScroll: true });
      onToggleColumn(id);
    },
    [onToggleColumn]
  );

  const virtualRows = rowVirtualizer.getVirtualItems();
  const virtualColumns = columnVirtualizer.getVirtualItems();
  const totalWidth = columnVirtualizer.getTotalSize();
  const lastIndex = virtualRows.length > 0 ? virtualRows[virtualRows.length - 1].index : -1;

  // Trang tải về có thể ít hàng hơn page size nên chỉ xác định "sắp đến cuối" dựa trên những hàng đã tải.
  useEffect(() => {
    // Đang sửa ô thì không tải: trang mới có thể thêm khoá con làm dịch chỉ số cột của ô đang sửa.
    if (!hasMore || loading || editing || lastIndex - newCount < loadedCount - 1 - END_THRESHOLD) return;
    if (requestedAt.current === loadedCount) return;
    requestedAt.current = loadedCount;
    onEndReached?.();
  }, [hasMore, loading, editing, lastIndex, newCount, loadedCount, onEndReached]);

  const header = (
    <div className={gridClasses.header} style={{ width: totalWidth }}>
      <div className={`${gridClasses.index} ${gridClasses.corner}`} />
      {virtualColumns.map(vc => {
        const column = cols[vc.index];
        if (!column) return null;
        const open = isColumnOpen(expanded, column);
        return (
          <div
            key={vc.key}
            data-hcol={vc.index}
            data-path={column.label}
            className={join(gridClasses.cell, sel.kind === 'col' && sel.cols.has(vc.index) && gridClasses.selected)}
            title={column.label}
            style={{ left: vc.start, width: vc.size }}
          >
            <div className={classes.headerContent}>
              {column.container ? (
                <ActionIcon
                  size="xs"
                  variant="subtle"
                  tooltip={open ? labels.collapse : labels.expand}
                  data-id={column.id}
                  onMouseDown={onMouseDownToggle}
                  onClick={onClickToggle}
                >
                  {open ? <ChevronDown size="0.875rem" /> : <ChevronRight size="0.875rem" />}
                </ActionIcon>
              ) : null}
              <span className={classes.label}>{column.label}</span>
            </div>
            <div
              className={gridClasses.resizer}
              data-id={column.id}
              data-resizer
              onPointerDown={onPointerDownResize}
              onPointerMove={onPointerMoveResize}
            />
          </div>
        );
      })}
    </div>
  );

  /** Hàng cùng trạng thái (mới/đã sửa/đã xóa), lựa chọn, ô đang hoạt động và trình chỉnh sửa ô. */
  const renderRow = useCallback(
    (d: number, key: React.Key, style: React.CSSProperties) => {
      const state = docs.stateOf(d);
      const doc = docs.getDoc(d);
      const original = state === 'Edited' ? docs.getOriginal(d) : undefined;
      const rowRange = range && d >= range.r1 && d <= range.r2 ? range : null;
      const cursorCol = sel.kind === 'cell' && sel.cursor?.row === d ? sel.cursor.col : -1;
      return (
        <div
          key={key}
          data-row={d}
          data-state={state?.toLowerCase()}
          className={join(
            gridClasses.row,
            classes.hoverRow,
            state && gridClasses[`row${state}`],
            sel.kind === 'row' && sel.rows.has(d) && gridClasses.selected
          )}
          style={style}
        >
          <div
            data-col={-1}
            className={join(gridClasses.index, state && gridClasses[`index${state}`])}
            title={state ? edit?.labels[`row${state}`] : undefined}
          >
            {d + 1}
          </div>
          {virtualColumns.map(vc => {
            const column = cols[vc.index];
            if (!column) return null;
            const cellStyle = { left: vc.start, width: vc.size };
            if (editing && editing.row === d && editing.col === vc.index) {
              return (
                <div
                  key={vc.key}
                  data-col={vc.index}
                  data-path={column.label}
                  data-editing
                  className={join(gridClasses.cell, pickable && gridClasses.cellPick)}
                  style={cellStyle}
                >
                  <input
                    ref={editorRef}
                    className={gridClasses.editor}
                    defaultValue={editing.start}
                    spellCheck={false}
                    onKeyDown={onKeyDownEditor}
                    onInput={onInputEditor}
                    onBlur={onBlurEditor}
                  />
                  {pickable && (
                    <ActionIcon
                      size="xs"
                      variant="subtle"
                      tooltip={pickLabel}
                      data-pick-value
                      onMouseDown={keepEditorFocus}
                      onClick={onClickPicker}
                    >
                      <Ellipsis size="0.875rem" />
                    </ActionIcon>
                  )}
                </div>
              );
            }
            const raw = getAt(doc, column.path);
            const value = raw === undefined ? '' : displayValue(raw, summary);
            const type = column.container && raw !== undefined ? bsonType(raw) : null;
            const nested = type === 'Document' || type === 'Array';
            const changed = state === 'Edited' && !sameValue(raw, getAt(original, column.path));
            const tinted =
              sel.kind === 'col'
                ? sel.cols.has(vc.index)
                : rowRange !== null && vc.index >= rowRange.c1 && vc.index <= rowRange.c2;
            const open = nested && isColumnOpen(expanded, column);
            return (
              <div
                key={vc.key}
                data-col={vc.index}
                data-path={column.label}
                data-edited={changed ? 'true' : undefined}
                className={join(
                  gridClasses.cell,
                  value === null && gridClasses.null,
                  nested && classes.summary,
                  cursorCol === vc.index && gridClasses.focused,
                  tinted && gridClasses.selected,
                  changed && gridClasses.cellEdited
                )}
                title={value === null ? undefined : clip(value, MAX_TITLE_CHARS)}
                style={cellStyle}
              >
                {nested ? (
                  <>
                    <span className={classes.cellText}>{clip(value ?? '', MAX_CELL_CHARS)}</span>
                    <ActionIcon
                      size="xs"
                      variant="subtle"
                      className={classes.cellToggle}
                      tooltip={open ? labels.collapse : labels.expand}
                      data-cell-toggle
                      data-id={column.id}
                      data-active={selectedRows.has(d) ? 'true' : undefined}
                      onMouseDown={onMouseDownToggle}
                      onDoubleClick={onDoubleClickToggle}
                      onClick={onClickToggle}
                    >
                      {open ? <ChevronDown size="0.875rem" /> : <ChevronRight size="0.875rem" />}
                    </ActionIcon>
                  </>
                ) : value === null ? (
                  nullText
                ) : (
                  clip(value, MAX_CELL_CHARS)
                )}
              </div>
            );
          })}
        </div>
      );
    },
    [
      docs,
      edit,
      sel,
      range,
      editing,
      virtualColumns,
      cols,
      summary,
      expanded,
      selectedRows,
      labels.collapse,
      labels.expand,
      nullText,
      editorRef,
      onKeyDownEditor,
      onInputEditor,
      onBlurEditor,
      pickable,
      onClickPicker,
      pickLabel,
      onClickToggle,
    ]
  );

  const body = (
    <div
      ref={scrollRef}
      data-mongo-view="grid"
      className={`${gridClasses.root} ${gridClasses.selectable}`}
      tabIndex={0}
      onKeyDown={onKeyDownGrid}
      onMouseDown={selection.onMouseDownGrid}
      onDoubleClick={edit ? onDoubleClickGrid : undefined}
      onContextMenu={selection.onContextMenuGrid}
      onScroll={onScrollGrid}
    >
      <div className={gridClasses.canvas} style={{ width: totalWidth, height: rowVirtualizer.getTotalSize() }}>
        {header}
        {virtualRows.map(row =>
          renderRow(row.index, row.key, { width: totalWidth, transform: `translateY(${row.start}px)` })
        )}
      </div>
    </div>
  );

  // Mọi hàng được chọn đều là hàng đã tải và đã xóa: menu cho phép khôi phục chúng. Chỉ tính khi menu đang mở.
  const restore = !!edit && menuOpen && isAllDeletedLoaded(selection.selectedRows, newCount, edit.deleted);
  // Delete field áp dụng được khi có ít nhất một ô trong vùng chọn là field của Document; chỉ tính khi menu đang mở.
  const { getTarget } = selection;
  const removable = useMemo(() => {
    const target = edit && menuOpen ? getTarget() : null;
    return (
      !!target &&
      target.rows.some(row => target.cols.some(col => !!cols[col] && docs.canRemoveField(row, cols[col].path)))
    );
  }, [edit, menuOpen, getTarget, cols, docs]);

  const onClickMenuDeleteField = useCallback(() => {
    const target = getTarget();
    if (!target) return;
    docs.removeFields(
      target.rows.flatMap(row => target.cols.flatMap(col => (cols[col] ? [{ row, path: cols[col].path }] : [])))
    );
  }, [getTarget, cols, docs]);

  return (
    <Menu width="12.5rem" opened={menuOpen} onChange={onChangeMenu}>
      <Menu.ContextMenu>{body}</Menu.ContextMenu>
      <Menu.Dropdown>
        <Menu.Item leftSection={<Copy size="1rem" />} onClick={selection.onClickMenuCopy}>
          {copyLabels.copy}
        </Menu.Item>
        <Menu.Item leftSection={<ClipboardList size="1rem" />} onClick={selection.onClickMenuCopyWithHeaders}>
          {copyLabels.copyWithHeaders}
        </Menu.Item>
        {edit ? (
          <>
            <Menu.Divider />
            <Menu.Item leftSection={<Ban size="1rem" />} onClick={grid.onClickMenuNull}>
              {edit.labels.setNull}
            </Menu.Item>
            <Menu.Item leftSection={<CircleMinus size="1rem" />} disabled={!removable} onClick={onClickMenuDeleteField}>
              {labels.deleteField}
            </Menu.Item>
            <Menu.Item
              leftSection={restore ? <RotateCcw size="1rem" /> : <Trash2 size="1rem" />}
              onClick={grid.onClickMenuDelete}
            >
              {restore ? edit.labels.restoreRows : edit.labels.deleteRows}
            </Menu.Item>
          </>
        ) : null}
      </Menu.Dropdown>
    </Menu>
  );
}
export default memo(MongoGrid);
