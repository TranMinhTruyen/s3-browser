import { Tooltip } from '@mantine/core';
import { type Range, useVirtualizer } from '@tanstack/react-virtual';
import { Check, ChevronRight, CircleMinus, Ellipsis, Plus, X } from 'lucide-react';
import {
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRemeasureOnScale, useUiScale } from '@/common/hooks/useUiScale';
import { MONGO_DATE_TARGET } from '@/common/utils/dateTimeValue';
import ActionIcon from '@/components/buttons/ActionIcon';
import gridClasses from '@/components/display/dataGrid/DataGrid.module.css';
import { type GridEdit, keepEditorFocus } from '@/components/display/dataGrid/useGridEdit';
import { type Expansion, isOpen } from '@/components/display/mongoView/expansion';
import classes from '@/components/display/mongoView/MongoTree.module.css';
import {
  ADD_TYPES,
  type BsonType,
  bsonType,
  displayValue,
  getAt,
  type MongoEditError,
  type MongoPath,
  NO_VALUE_TYPES,
  sameValue,
} from '@/components/display/mongoView/mongoValue';
import { withPinned } from '@/components/display/mongoView/pinnedRange';
import type { MongoDocs } from '@/components/display/mongoView/useMongoDocs';
import SelectInput from '@/components/inputs/SelectInput';
import { showDateTimePickerModal } from '@/components/modals/lazyModals';

const ROW_HEIGHT = 32;
/** Bỏ chọn khi click lại được hoãn một nhịp để double click (sửa, mở/đóng) kịp huỷ. */
const DESELECT_DELAY = 250;
/** Bắt đầu tải khi hàng cuối đang hiển thị còn cách cuối danh sách đã tải khoảng này. */
const END_THRESHOLD = 10;
const MAX_VALUE_CHARS = 200;
const MAX_TITLE_CHARS = 1000;
const ROOT: MongoPath = [];
const NO_SELECTION: ReadonlySet<number> = new Set();
const TYPE_DATA = [...ADD_TYPES];
/** Bằng `openDelay` của `components/buttons/ActionIcon`. */
const TOOLTIP_DELAY = 300;
const ROW_BUTTON_COLORS = {
  red: { '--ai-bg': 'var(--mantine-color-red-filled)', '--ai-hover': 'var(--mantine-color-red-filled-hover)' },
  blue: { '--ai-bg': 'var(--mantine-color-blue-filled)', '--ai-hover': 'var(--mantine-color-blue-filled-hover)' },
} as Record<'red' | 'blue', CSSProperties>;

const clip = (value: string, max: number) => (value.length > max ? value.slice(0, max) : value);
const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');
const stopPropagation = (e: { stopPropagation: () => void }) => e.stopPropagation();

/** Node của một document (`depth` 0 là node gốc, `value` chỉ có ở node con) hoặc hàng "+" cuối danh sách con của Document. */
type TreeItem =
  | { kind: 'node'; id: string; row: number; path: MongoPath; depth: number; value: unknown }
  | { kind: 'add'; id: string; row: number; path: MongoPath; depth: number };

/** Node đang mở bên dưới một node gốc; `stamp` ghi các đầu vào khác ngoài chính document. */
type DocItems = { doc: unknown; stamp: string; items: TreeItem[] };

/** Node đang mở bên dưới node gốc của một document, gồm hàng "+" của các Document. */
function childItems(docs: MongoDocs, expanded: Expansion, row: number, key: string): TreeItem[] {
  const out: TreeItem[] = [];
  const walk = (path: MongoPath, depth: number, value: unknown) => {
    const type = bsonType(value);
    let keys: string[];
    if (type === 'Document') {
      const obj = value as Record<string, unknown>;
      keys = Object.keys(obj);
      // Document mới: các khoá của cột chưa có trong document hiện ra như node thiếu để nhập.
      if (docs.stateOf(row) === 'New') {
        for (const col of docs.childrenOf(path)) {
          const name = col.path[col.path.length - 1];
          if (!Object.hasOwn(obj, name)) keys.push(name);
        }
      }
    } else if (type === 'Array') {
      keys = (value as unknown[]).map((_, i) => String(i));
    } else {
      return;
    }
    for (const name of keys) {
      const childPath = [...path, name];
      const id = `${key}|${JSON.stringify(childPath)}`;
      const child = getAt(value, [name]);
      out.push({ kind: 'node', id, row, path: childPath, depth: depth + 1, value: child });
      if (isOpen(expanded, id)) walk(childPath, depth + 1, child);
    }
    if (type === 'Document' && docs.canAddField(row, path)) {
      out.push({ kind: 'add', id: `${key}|+${JSON.stringify(path)}`, row, path, depth: depth + 1 });
    }
  };
  walk(ROOT, 0, docs.getDoc(row));
  return out;
}

/** Id ngoại lệ của từng document, nối thành một chuỗi để biết document nào phải dựng lại. */
function exceptionsByDoc(ids: ReadonlySet<string>) {
  const out = new Map<string, string>();
  for (const id of ids) {
    const key = id.slice(0, id.indexOf('|'));
    out.set(key, `${out.get(key) ?? ''}\n${id}`);
  }
  return out;
}

/**
 * Danh sách phẳng các node đang hiện. Document đang đóng không được đọc; document đang mở dùng lại node của lần dựng trước
 * khi không có gì đổi (document mới luôn dựng lại vì node của nó còn phụ thuộc tập cột).
 */
function visibleItems(docs: MongoDocs, expanded: Expansion, previous: ReadonlyMap<string, DocItems>) {
  const exceptions = exceptionsByDoc(expanded.ids);
  const cache = new Map<string, DocItems>();
  const items: TreeItem[] = [];
  const { count, newCount } = docs;
  for (let row = 0; row < count; row++) {
    // Document mới đặt trước, đánh số ngược để id không đổi khi thêm hàng mới.
    const key = row < newCount ? `N${newCount - 1 - row}` : `L${row - newCount}`;
    const id = `${key}|[]`;
    items.push({ kind: 'node', id, row, path: ROOT, depth: 0, value: undefined });
    if (!isOpen(expanded, id)) continue;
    const doc = docs.getDoc(row);
    const stamp = `${row} ${docs.stateOf(row)} ${expanded.all}${exceptions.get(key) ?? ''}`;
    const cached = row < newCount ? undefined : previous.get(key);
    const entry =
      cached && cached.doc === doc && cached.stamp === stamp
        ? cached
        : { doc, stamp, items: childItems(docs, expanded, row, key) };
    cache.set(key, entry);
    for (const item of entry.items) items.push(item);
  }
  return { items, cache };
}

type TreeLabels = {
  documentSummary: (count: number) => string;
  arraySummary: (count: number) => string;
  tree: string;
  addField: string;
  deleteField: string;
  fieldName: string;
  fieldValue: string;
  fieldType: string;
  cancel: string;
};

type AddFormProps = {
  row: number;
  path: MongoPath;
  docs: MongoDocs;
  labels: TreeLabels;
  onClose: () => void;
  onEditError: (error: MongoEditError) => void;
};

/** Form thêm field (tên, giá trị, kiểu); state mất khi đóng form hoặc hàng cuộn ra khỏi khung. */
function MongoAddForm({ row, path, docs, labels, onClose, onEditError }: AddFormProps) {
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [type, setType] = useState<BsonType>('String');

  const onChangeName = useCallback((e: ChangeEvent<HTMLInputElement>) => setName(e.currentTarget.value), []);
  const onChangeValue = useCallback((e: ChangeEvent<HTMLInputElement>) => setValue(e.currentTarget.value), []);
  const onChangeType = useCallback((next: string | null) => {
    if (next) setType(next as BsonType);
  }, []);
  const onClickConfirm = useCallback(() => {
    const error = docs.addField(row, path, name, type, value);
    if (error) onEditError(error);
    else onClose();
  }, [docs, row, path, name, type, value, onEditError, onClose]);
  const onKeyDownInput = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onClickConfirm();
      } else if (e.key === 'Escape') {
        onClose();
      }
    },
    [onClickConfirm, onClose]
  );

  return (
    <div
      data-add-form
      className={classes.addForm}
      onKeyDown={stopPropagation}
      onClick={stopPropagation}
      onMouseDown={stopPropagation}
      onDoubleClick={stopPropagation}
    >
      <input
        className={`${gridClasses.editor} ${classes.addName}`}
        aria-label={labels.fieldName}
        placeholder={labels.fieldName}
        autoFocus
        spellCheck={false}
        value={name}
        onChange={onChangeName}
        onKeyDown={onKeyDownInput}
      />
      <input
        className={`${gridClasses.editor} ${classes.addValue}`}
        aria-label={labels.fieldValue}
        placeholder={labels.fieldValue}
        spellCheck={false}
        disabled={NO_VALUE_TYPES.has(type)}
        value={value}
        onChange={onChangeValue}
        onKeyDown={onKeyDownInput}
      />
      <SelectInput
        size="xs"
        w="7rem"
        aria-label={labels.fieldType}
        data={TYPE_DATA}
        value={type}
        allowDeselect={false}
        withCheckIcon={false}
        onChange={onChangeType}
      />
      <ActionIcon size="xs" color="green" tooltip={labels.addField} data-add-confirm onClick={onClickConfirm}>
        <Check size="0.875rem" />
      </ActionIcon>
      <ActionIcon size="xs" color="red" tooltip={labels.cancel} data-add-cancel onClick={onClose}>
        <X size="0.875rem" />
      </ActionIcon>
    </div>
  );
}

type MongoRowButtonProps = ComponentPropsWithoutRef<'button'> & { color: 'red' | 'blue'; label: string };

/** Nút trên hàng, nhìn như `ActionIcon` filled; `Tooltip` chỉ mount khi rê chuột để cuộn nhanh không phải dựng nó. */
function MongoRowButton({ color, label, className, ...buttonProps }: MongoRowButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [hinted, setHinted] = useState(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onMouseEnter = useCallback(() => {
    timer.current = setTimeout(() => setHinted(true), TOOLTIP_DELAY);
  }, []);
  const onMouseLeave = useCallback(() => {
    clearTimeout(timer.current);
    setHinted(false);
  }, []);
  return (
    <>
      <button
        {...buttonProps}
        ref={ref}
        type="button"
        aria-label={label}
        data-variant="filled"
        className={join('mantine-focus-auto', 'mantine-active', classes.rowButton, className)}
        style={ROW_BUTTON_COLORS[color]}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      />
      {hinted && <Tooltip target={ref} opened label={label} withinPortal />}
    </>
  );
}

type AddRowProps = AddFormProps & {
  id: string;
  depth: number;
  start: number;
  adding: boolean;
  onOpen: (id: string) => void;
};

/** Hàng "+" cuối node Document đang mở: nút "+" hoặc form thêm field. */
const MongoAddFieldRow = memo(function MongoAddFieldRow(props: AddRowProps) {
  const { id, depth, start, adding, onOpen, ...form } = props;
  const style = useMemo(
    () => ({ transform: `translateY(${start}px)`, paddingLeft: `calc(${depth} * 1rem + 0.25rem)` }),
    [start, depth]
  );
  const onClickOpen = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onOpen(id);
    },
    [onOpen, id]
  );
  return (
    <div role="none" className={classes.row} style={style}>
      {adding ? (
        <MongoAddForm {...form} />
      ) : (
        <MongoRowButton
          color="blue"
          label={form.labels.addField}
          data-add-field
          data-doc={form.row}
          data-path={form.path.join('.')}
          onClick={onClickOpen}
        >
          <Plus size="0.875rem" />
        </MongoRowButton>
      )}
    </div>
  );
});

type RowProps = {
  index: number;
  row: number;
  depth: number;
  start: number;
  pathText: string;
  keyText: string;
  text: string;
  typeName: string;
  isNull: boolean;
  container: boolean;
  open: boolean;
  selected: boolean;
  state: 'New' | 'Edited' | 'Deleted' | undefined;
  edited: boolean;
  removable: boolean;
  editing: string | null;
  deleteLabel: string;
  /** Tooltip nút chọn ngày giờ; chỉ khác null ở node Date đang sửa. */
  pickLabel: string | null;
  onClickRow: (e: MouseEvent<HTMLDivElement>) => void;
  onDoubleClickRow: (e: MouseEvent<HTMLDivElement>) => void;
  onClickToggle: (e: MouseEvent<HTMLElement>) => void;
  onClickRemove: (e: MouseEvent<HTMLButtonElement>) => void;
  onClickPick: () => void;
  editorRef: (el: HTMLInputElement | null) => void;
  onKeyDownEditor: (e: KeyboardEvent<HTMLInputElement>) => void;
  onInputEditor: () => void;
  onBlurEditor: (e: FocusEvent<HTMLInputElement>) => void;
};

/** Một node: mũi tên mở/đóng, khoá, giá trị (sửa tại chỗ khi `editing` không null), nút xoá field và cột kiểu. */
const MongoTreeRow = memo(function MongoTreeRow(props: RowProps) {
  const { index, row, depth, start, pathText, keyText, text, typeName, isNull, container, open, selected } = props;
  const { state, edited, removable, editing, deleteLabel, pickLabel } = props;
  const style = useMemo(
    () => ({ transform: `translateY(${start}px)`, paddingLeft: `calc(${depth} * 1rem + 0.25rem)` }),
    [start, depth]
  );
  return (
    <div
      role="treeitem"
      aria-level={depth + 1}
      aria-expanded={container ? open : undefined}
      aria-selected={selected}
      data-index={index}
      data-doc={row}
      data-path={pathText}
      data-state={depth === 0 ? state?.toLowerCase() : undefined}
      className={join(classes.row, state && gridClasses[`row${state}`], selected && gridClasses.selected)}
      style={style}
      onClick={props.onClickRow}
      onDoubleClick={props.onDoubleClickRow}
    >
      <span
        data-toggle
        className={join(classes.toggle, container && open && classes.open)}
        onClick={container ? props.onClickToggle : undefined}
      >
        {container ? <ChevronRight size="1rem" /> : null}
      </span>
      <span className={classes.key}>{keyText}</span>
      {editing === null ? (
        <span
          data-value
          data-edited={edited ? 'true' : undefined}
          className={join(classes.value, isNull && gridClasses.null, edited && gridClasses.cellEdited)}
          title={clip(text, MAX_TITLE_CHARS)}
        >
          {clip(text, MAX_VALUE_CHARS)}
        </span>
      ) : (
        <span data-value data-editing className={join(classes.value, classes.valueEditing)}>
          <input
            ref={props.editorRef}
            className={gridClasses.editor}
            defaultValue={editing}
            spellCheck={false}
            onKeyDown={props.onKeyDownEditor}
            onInput={props.onInputEditor}
            onBlur={props.onBlurEditor}
            onClick={stopPropagation}
            onDoubleClick={stopPropagation}
          />
          {pickLabel !== null && (
            <ActionIcon
              size="xs"
              tooltip={pickLabel}
              data-pick-value
              onMouseDown={keepEditorFocus}
              onDoubleClick={stopPropagation}
              onClick={props.onClickPick}
            >
              <Ellipsis size="0.875rem" />
            </ActionIcon>
          )}
        </span>
      )}
      {removable ? (
        <MongoRowButton
          color="red"
          className={classes.rowAction}
          label={deleteLabel}
          data-remove-field
          onMouseDown={stopPropagation}
          onDoubleClick={stopPropagation}
          onClick={props.onClickRemove}
        >
          <CircleMinus size="0.875rem" />
        </MongoRowButton>
      ) : null}
      <span data-type className={classes.type}>
        {typeName}
      </span>
    </div>
  );
});

type MongoTreeProps = {
  /** Kết quả `useMongoDocs` của `MongoDocumentView`. */
  docs: MongoDocs;
  /** Nội dung hiển thị cho giá trị NULL (đã được dịch). */
  nullText: string;
  labels: TreeLabels;
  /** Node đang mở; state ở cha để giữ khi đổi chế độ xem. */
  expanded: Expansion;
  onToggleNode: (id: string) => void;
  hasMore?: boolean;
  loading?: boolean;
  onEndReached?: () => void;
  /** Cho phép sửa/chọn document; không có thì chỉ xem. */
  edit?: GridEdit;
  onEditError: (error: MongoEditError) => void;
};

/** Cây document MongoDB: mỗi document một node gốc, node con thụt lề, cột kiểu bên phải. Virtualize theo node đang hiện. */
function MongoTree(props: MongoTreeProps) {
  const { docs, nullText, labels, expanded, onToggleNode, hasMore = false, loading = false } = props;
  const { onEndReached, edit, onEditError } = props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestedAt = useRef(-1);
  const scale = useUiScale();
  const { count, newCount } = docs;
  const loadedCount = count - newCount;
  const onSelectionChange = edit?.onSelectionChange;

  const summary = useMemo(
    () => ({ document: labels.documentSummary, array: labels.arraySummary }),
    [labels.documentSummary, labels.arraySummary]
  );

  const docCache = useRef<ReadonlyMap<string, DocItems>>(new Map());
  const items = useMemo(() => {
    const built = visibleItems(docs, expanded, docCache.current);
    docCache.current = built.cache;
    return built.items;
  }, [docs, expanded]);
  // Virtualizer tính lại kích thước mọi hàng khi hàm này đổi identity nên nó chỉ đổi theo danh sách.
  const getItemKey = useCallback((i: number) => items[i]?.id ?? i, [items]);
  // Handler của hàng đọc danh sách mới nhất qua ref nên giữ nguyên identity khi danh sách đổi.
  const itemsRef = useRef(items);
  itemsRef.current = items;

  // Node đang sửa vẫn được render khi cuộn ra ngoài khung để không mất input.
  const [editing, setEditing] = useState<{ id: string; start: string; pick: boolean } | null>(null);
  const pinned = editing ? items.findIndex(item => item.id === editing.id) : -1;
  // Virtualizer memo chỉ số hiển thị theo identity của hàm này nên nó phải đổi khi node ghim đổi.
  const extractRange = useCallback((range: Range) => withPinned(range, pinned), [pinned]);

  // React Compiler đang tắt nên quy tắc lint chỉ dành cho compiler này không áp dụng.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => Math.round(ROW_HEIGHT * scale),
    getItemKey,
    rangeExtractor: extractRange,
    overscan: 10,
  });
  useRemeasureOnScale(virtualizer, scale);
  const virtualItems = virtualizer.getVirtualItems();
  const lastRow = virtualItems.length > 0 ? (items[virtualItems[virtualItems.length - 1].index]?.row ?? -1) : -1;

  // Trang tải về có thể ít hàng hơn page size nên chỉ xác định "sắp đến cuối" dựa trên những hàng đã tải.
  useEffect(() => {
    if (!hasMore || loading || lastRow - newCount < loadedCount - 1 - END_THRESHOLD) return;
    if (requestedAt.current === loadedCount) return;
    requestedAt.current = loadedCount;
    onEndReached?.();
  }, [hasMore, loading, lastRow, newCount, loadedCount, onEndReached]);

  // Chọn document.
  const [selected, setSelected] = useState<ReadonlySet<number>>(NO_SELECTION);
  const anchor = useRef(-1);
  const [addingId, setAddingId] = useState<string | null>(null);
  const adding = edit ? addingId : null;
  const deselectTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(deselectTimer.current), []);
  const select = useCallback(
    (next: ReadonlySet<number>) => {
      setSelected(next);
      onSelectionChange?.([...next].sort((a, b) => a - b));
    },
    [onSelectionChange]
  );

  // Số document mới đổi (thêm, xoá, rollback) làm chỉ số hàng dịch chuyển.
  const previousNew = useRef(newCount);
  useEffect(() => {
    if (previousNew.current === newCount) return;
    previousNew.current = newCount;
    clearTimeout(deselectTimer.current);
    anchor.current = -1;
    setAddingId(null);
    select(NO_SELECTION);
  }, [newCount, select]);

  const itemOf = useCallback((el: Element): TreeItem | undefined => {
    const holder = el.closest<HTMLElement>('[data-index]');
    return holder ? itemsRef.current[Number(holder.dataset.index)] : undefined;
  }, []);

  const onClickRow = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      const item = itemOf(e.currentTarget);
      if (!edit || !item) return;
      clearTimeout(deselectTimer.current);
      const { row } = item;
      const mod = e.ctrlKey || e.metaKey;
      if (!e.shiftKey && !mod && selected.size === 1 && selected.has(row)) {
        anchor.current = row;
        if (e.detail === 1) deselectTimer.current = setTimeout(() => select(NO_SELECTION), DESELECT_DELAY);
        return;
      }
      let next: Set<number>;
      if (e.shiftKey && anchor.current >= 0) {
        const [from, to] = [Math.min(anchor.current, row), Math.max(anchor.current, row)];
        next = new Set(Array.from({ length: to - from + 1 }, (_, i) => from + i));
      } else {
        next = mod ? new Set(selected) : new Set();
        if (!(mod && next.delete(row))) next.add(row);
        anchor.current = row;
      }
      select(next);
    },
    [edit, selected, itemOf, select]
  );

  const onClickToggle = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      e.stopPropagation();
      const item = itemOf(e.currentTarget);
      if (item) onToggleNode(item.id);
    },
    [itemOf, onToggleNode]
  );

  const onClickRemove = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const item = itemOf(e.currentTarget);
      if (item) docs.removeFields([{ row: item.row, path: item.path }]);
    },
    [itemOf, docs]
  );

  // Sửa tại chỗ: `editingRef` giữ ô đang sửa; `base` null nghĩa là ô Null/thiếu (chỉ lưu khi đã gõ).
  const editingRef = useRef<{ row: number; path: MongoPath; base: string | null } | null>(null);
  // Enter/Esc đóng editor và unmount input phát thêm blur nên chỉ xử lý sự kiện đầu tiên.
  const closed = useRef(true);
  const touched = useRef(false);

  /** Đóng editor; `save` lưu `text` (null là đặt giá trị Null) nếu đã đổi. */
  const finishEdit = useCallback(
    (text: string | null, save: boolean) => {
      const current = editingRef.current;
      if (!current || closed.current) return;
      closed.current = true;
      editingRef.current = null;
      setEditing(null);
      if (!save) return;
      if (text !== null && (current.base === null ? !touched.current && text === '' : text === current.base)) return;
      const error = docs.apply([{ row: current.row, path: current.path }], text);
      if (error) onEditError(error);
    },
    [docs, onEditError]
  );

  const onDoubleClickRow = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      const item = itemOf(e.currentTarget);
      if (!item || item.kind !== 'node') return;
      const value = item.depth === 0 ? docs.getDoc(item.row) : item.value;
      const type = bsonType(value);
      if (item.depth === 0 || type === 'Document' || type === 'Array') {
        onToggleNode(item.id);
        return;
      }
      if (!(e.target instanceof Element && e.target.closest('[data-value]'))) return;
      if (editingRef.current || docs.editTypeOf(item.row, item.path) === null) return;
      const base = value === undefined || type === 'Null' ? null : (displayValue(value, summary) ?? null);
      editingRef.current = { row: item.row, path: item.path, base };
      touched.current = false;
      closed.current = false;
      setEditing({
        id: item.id,
        start: base ?? '',
        pick: edit?.picker !== undefined && docs.editTypeOf(item.row, item.path) === 'Date',
      });
    },
    [itemOf, docs, summary, onToggleNode, edit?.picker]
  );

  const onKeyDownEditor = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      e.stopPropagation();
      if (e.key === 'Enter') finishEdit(e.currentTarget.value, true);
      else if (e.key === 'Escape') finishEdit(null, false);
      else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        finishEdit(null, true);
      }
    },
    [finishEdit]
  );
  const onInputEditor = useCallback(() => {
    touched.current = true;
  }, []);
  const onBlurEditor = useCallback(
    (e: FocusEvent<HTMLInputElement>) => finishEdit(e.currentTarget.value, true),
    [finishEdit]
  );
  // Focus input và đặt caret ở cuối; ổn định để chỉ chạy khi input mount.
  const inputRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useCallback((el: HTMLInputElement | null) => {
    inputRef.current = el;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  /** Nút "...": đóng editor không lưu (như Esc), mở hộp chọn với chữ đang gõ; OK ghi `$date` qua `docs.apply`. */
  const onClickPick = useCallback(() => {
    const current = editingRef.current;
    if (!current) return;
    const text = inputRef.current?.value ?? '';
    finishEdit(null, false);
    void showDateTimePickerModal({ target: MONGO_DATE_TARGET, text }).then(value => {
      if (typeof value !== 'string') return;
      const error = docs.apply([{ row: current.row, path: current.path }], value);
      if (error) onEditError(error);
    });
  }, [finishEdit, docs, onEditError]);

  const onCloseAdd = useCallback(() => setAddingId(null), []);

  return (
    <div
      ref={scrollRef}
      role="tree"
      aria-label={labels.tree}
      data-mongo-view="tree"
      tabIndex={0}
      className={classes.root}
    >
      <div className={classes.canvas} style={{ height: virtualizer.getTotalSize() }}>
        {virtualItems.map(vi => {
          const item = items[vi.index];
          if (!item) return null;
          if (item.kind === 'add') {
            return (
              <MongoAddFieldRow
                key={item.id}
                id={item.id}
                row={item.row}
                path={item.path}
                depth={item.depth}
                start={vi.start}
                adding={adding === item.id}
                docs={docs}
                labels={labels}
                onOpen={setAddingId}
                onClose={onCloseAdd}
                onEditError={onEditError}
              />
            );
          }
          const isRoot = item.depth === 0;
          const value = isRoot ? docs.getDoc(item.row) : item.value;
          const type = isRoot ? 'Document' : value === undefined ? null : bsonType(value);
          const container = isRoot ? bsonType(value) === 'Document' : type === 'Document' || type === 'Array';
          const shown = value === undefined ? '' : displayValue(value, summary);
          const state = docs.stateOf(item.row);
          return (
            <MongoTreeRow
              key={item.id}
              index={vi.index}
              row={item.row}
              depth={item.depth}
              start={vi.start}
              pathText={item.path.join('.')}
              keyText={isRoot ? String(item.row + 1) : `${item.path[item.path.length - 1]}:`}
              text={
                isRoot
                  ? container
                    ? labels.documentSummary(Object.keys(value as object).length)
                    : ''
                  : (shown ?? nullText)
              }
              typeName={type ?? ''}
              isNull={!isRoot && shown === null}
              container={container}
              open={isOpen(expanded, item.id)}
              selected={selected.has(item.row)}
              state={state}
              edited={state === 'Edited' && !isRoot && !sameValue(value, getAt(docs.getOriginal(item.row), item.path))}
              removable={!isRoot && docs.canRemoveField(item.row, item.path)}
              editing={editing?.id === item.id ? editing.start : null}
              deleteLabel={labels.deleteField}
              pickLabel={editing?.id === item.id && editing.pick ? (edit?.picker?.label ?? null) : null}
              onClickRow={onClickRow}
              onDoubleClickRow={onDoubleClickRow}
              onClickToggle={onClickToggle}
              onClickRemove={onClickRemove}
              onClickPick={onClickPick}
              editorRef={editorRef}
              onKeyDownEditor={onKeyDownEditor}
              onInputEditor={onInputEditor}
              onBlurEditor={onBlurEditor}
            />
          );
        })}
      </div>
    </div>
  );
}
export default memo(MongoTree);
