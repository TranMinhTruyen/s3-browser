import { useCallback, useMemo, useState } from 'react';
import type { GridEdit } from '@/components/display/dataGrid/useGridEdit';
import {
  type BsonType,
  bsonType,
  EDITABLE,
  getAt,
  type MongoEditError,
  type MongoPath,
  type MongoValue,
  parseInput,
  removeAt,
  sameValue,
  setAt,
} from '@/components/display/mongoView/mongoValue';

type Row = (string | null)[];
/** Document đã parse; `undefined` khi ô NULL hoặc chuỗi không phải JSON. */
type Doc = MongoValue | undefined;
type Target = { row: number; path: MongoPath };
type DocState = 'New' | 'Edited' | 'Deleted';

/** Một cột/node con của một đường dẫn: khoá, kiểu BSON đầu tiên khác Null đã gặp và có chứa Document/Array hay không. */
export type MongoColumn = { id: string; path: MongoPath; label: string; type: BsonType; container: boolean };

type ColumnState = { list: MongoColumn[]; keys: Map<string, number> };
/** Kết quả quét các document đã tải tại một đường dẫn; quét tăng dần khi tải thêm trang. */
type Scan = { head: Row | undefined; scanned: number; keys: Map<string, number>; result: readonly MongoColumn[] };
/** Kết quả hợp thêm các document đang sửa/mới vào `base`. */
type Merged = { base: readonly MongoColumn[]; editDocs: readonly Doc[]; merged: readonly MongoColumn[] };

const NO_ROWS: Row[] = [];
const NO_EDITED: ReadonlyMap<number, ReadonlyMap<number, string | null>> = new Map();
const NO_COLUMNS: readonly MongoColumn[] = [];

const parseDoc = (raw: string | null | undefined): Doc => {
  if (raw === null || raw === undefined) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

const isContainer = (type: BsonType) => type === 'Document' || type === 'Array';

/** Ghi nhận một khoá con; trả true khi danh sách đổi (khoá mới, hoặc kiểu/container được bổ sung). */
function addChild(state: ColumnState, path: MongoPath, key: string, value: unknown): boolean {
  const type = bsonType(value);
  const at = state.keys.get(key);
  if (at === undefined) {
    const childPath = [...path, key];
    state.keys.set(key, state.list.length);
    state.list.push({
      id: JSON.stringify(childPath),
      path: childPath,
      label: childPath.join('.'),
      type,
      container: isContainer(type),
    });
    return true;
  }
  const col = state.list[at];
  const nextType = col.type === 'Null' ? type : col.type;
  const nextContainer = col.container || isContainer(type);
  if (nextType === col.type && nextContainer === col.container) return false;
  state.list[at] = { ...col, type: nextType, container: nextContainer };
  return true;
}

/** Ghi nhận mọi khoá con của `value` (Document hoặc Array). */
function addChildren(state: ColumnState, path: MongoPath, value: unknown): boolean {
  let changed = false;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) changed = addChild(state, path, String(i), value[i]) || changed;
  } else if (value !== undefined && bsonType(value) === 'Document') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      changed = addChild(state, path, key, child) || changed;
    }
  }
  return changed;
}

/** Ở gốc, `_id` luôn đứng đầu. */
function idFirst(state: ColumnState, path: MongoPath) {
  const at = state.keys.get('_id');
  if (path.length > 0 || at === undefined || at === 0) return;
  state.list.unshift(...state.list.splice(at, 1));
  state.keys.clear();
  state.list.forEach((col, i) => {
    state.keys.set(col.path[0], i);
  });
}

const groupByRow = (targets: readonly Target[]) => {
  const byRow = new Map<number, MongoPath[]>();
  for (const { row, path } of targets) {
    const paths = byRow.get(row);
    if (paths) paths.push(path);
    else byRow.set(row, [path]);
  }
  return byRow;
};

/**
 * Đọc document MongoDB (canonical Extended JSON, plan.md §4.1.6) cho Grid, Tree và JSON: parse mỗi hàng một lần, tập cột/khoá con
 * theo đường dẫn, kiểu sửa được và áp giá trị sửa/thêm/xoá field thành document mới cho `onSetDocs`.
 * Hàng grid theo quy ước của `GridEdit`: hàng mới trước, rồi các hàng đã tải.
 */
export function useMongoDocs({
  rows,
  edit,
  onSetDocs,
}: {
  rows: Row[];
  edit?: GridEdit;
  /** Ghi document (JSON) của nhiều hàng grid bằng một lần cập nhật; `useTableEdits.setCellValues` cột 0. */
  onSetDocs?: (values: ReadonlyMap<number, string | null>) => void;
}) {
  const newRows = edit?.newRows ?? NO_ROWS;
  const edited = edit?.edited ?? NO_EDITED;
  const deleted = edit?.deleted;
  const hasEdit = !!edit;
  const newCount = newRows.length;

  const [parsed] = useState(() => new WeakMap<Row, Doc>());
  const [scans] = useState(() => new Map<string, Scan>());
  const [merges] = useState(() => new Map<string, Merged>());

  const newDocs = useMemo(() => newRows.map(row => (row[0] === null ? {} : parseDoc(row[0]))), [newRows]);
  // Chỉ parse lại document có chuỗi đổi (mỗi lần sửa `edited` đổi identity nhưng đa số hàng giữ nguyên chuỗi).
  const [editedCache] = useState(() => new Map<number, { raw: string | null | undefined; doc: Doc }>());
  const editedDocs = useMemo(() => {
    const out = new Map<number, Doc>();
    for (const [index, cells] of edited) {
      const raw = cells.get(0);
      let hit = editedCache.get(index);
      if (!hit || hit.raw !== raw) {
        hit = { raw, doc: parseDoc(raw) };
        editedCache.set(index, hit);
      }
      out.set(index, hit.doc);
    }
    for (const index of editedCache.keys()) if (!edited.has(index)) editedCache.delete(index);
    return out;
  }, [edited, editedCache]);
  /** Document mới và đang sửa (thường vài chục): hợp vào tập cột. */
  const editDocs = useMemo((): Doc[] => [...newDocs, ...editedDocs.values()], [newDocs, editedDocs]);

  const loadedDoc = useCallback(
    (index: number): Doc => {
      const row = rows[index];
      if (!row) return undefined;
      if (!parsed.has(row)) parsed.set(row, parseDoc(row[0]));
      return parsed.get(row);
    },
    [rows, parsed]
  );

  const getDoc = useCallback(
    (row: number): Doc => {
      if (row < newCount) return newDocs[row];
      const index = row - newCount;
      return editedDocs.has(index) ? editedDocs.get(index) : loadedDoc(index);
    },
    [newCount, newDocs, editedDocs, loadedDoc]
  );

  const getOriginal = useCallback(
    (row: number): Doc => (row < newCount ? undefined : loadedDoc(row - newCount)),
    [newCount, loadedDoc]
  );

  const stateOf = useCallback(
    (row: number): DocState | undefined => {
      if (row < newCount) return 'New';
      const index = row - newCount;
      return deleted?.has(index) ? 'Deleted' : edited.has(index) ? 'Edited' : undefined;
    },
    [newCount, deleted, edited]
  );

  const childrenOf = useCallback(
    (path: MongoPath): readonly MongoColumn[] => {
      const id = JSON.stringify(path);
      let scan = scans.get(id);
      if (!scan || scan.head !== rows[0] || rows.length < scan.scanned) {
        scan = { head: rows[0], scanned: 0, keys: new Map(), result: NO_COLUMNS };
        scans.set(id, scan);
      }
      if (scan.scanned < rows.length) {
        const state = { list: scan.result.slice(), keys: scan.keys };
        let changed = false;
        for (let i = scan.scanned; i < rows.length; i++) {
          changed = addChildren(state, path, getAt(loadedDoc(i), path)) || changed;
        }
        scan.scanned = rows.length;
        if (changed) {
          idFirst(state, path);
          scan.result = state.list;
        }
      }
      const base = scan.result;
      if (editDocs.length === 0) return base;

      const cached = merges.get(id);
      if (cached && cached.base === base && cached.editDocs === editDocs) return cached.merged;
      const state = { list: base.slice(), keys: new Map(base.map((col, i) => [col.path[col.path.length - 1], i])) };
      let changed = false;
      for (const doc of editDocs) changed = addChildren(state, path, getAt(doc, path)) || changed;
      if (changed) idFirst(state, path);
      const merged = changed ? state.list : base;
      merges.set(id, { base, editDocs, merged });
      return merged;
    },
    [rows, loadedDoc, editDocs, scans, merges]
  );

  const columnOf = useCallback(
    (path: MongoPath): MongoColumn | undefined => {
      const id = JSON.stringify(path);
      return childrenOf(path.slice(0, -1)).find(col => col.id === id);
    },
    [childrenOf]
  );

  /** Kiểu của cột tại `path` cho ô thiếu/Null: không rõ thì String; kiểu không sửa được thì `null`. */
  const columnEditType = useCallback(
    (path: MongoPath): BsonType | null => {
      const type = columnOf(path)?.type;
      const next = !type || type === 'Null' ? 'String' : type;
      return EDITABLE.has(next) ? next : null;
    },
    [columnOf]
  );

  /** Hàng đã tải có `_id` chỉ đọc (MongoDB cấm đổi `_id`). */
  const isLockedId = useCallback((row: number, path: MongoPath) => row >= newCount && path[0] === '_id', [newCount]);

  const isDeleted = useCallback(
    (row: number) => row >= newCount && !!deleted?.has(row - newCount),
    [newCount, deleted]
  );

  const editTypeOf = useCallback(
    (row: number, path: MongoPath): BsonType | null => {
      if (!hasEdit || isDeleted(row) || isLockedId(row, path)) return null;
      const doc = getDoc(row);
      if (doc === undefined) return null;
      let cur: MongoValue | undefined = doc;
      for (let k = 0; k < path.length; k++) {
        const type = bsonType(cur);
        const seg = path[k];
        if (type === 'Document') {
          if (Object.hasOwn(cur as object, seg)) {
            cur = (cur as Record<string, unknown>)[seg];
            continue;
          }
          // Từ đây trở xuống thiếu: chỉ tạo được khi mọi tổ tiên thiếu đều là cột Document.
          for (let j = k; j < path.length - 1; j++) {
            if (columnOf(path.slice(0, j + 1))?.type !== 'Document') return null;
          }
          return columnEditType(path);
        }
        if (type !== 'Array' || !(Number(seg) < (cur as unknown[]).length)) return null;
        cur = (cur as unknown[])[Number(seg)];
      }
      const type = bsonType(cur);
      if (type === 'Null') return columnEditType(path);
      return EDITABLE.has(type) ? type : null;
    },
    [hasEdit, isDeleted, isLockedId, getDoc, columnOf, columnEditType]
  );

  /**
   * Ghi các document mới bằng một lần gọi `onSetDocs`; trùng bản đang hiện thì bỏ qua, trùng bản gốc thì gửi chuỗi gốc
   * để `useTableEdits` xoá thay đổi.
   */
  const commitDocs = useCallback(
    (docs: ReadonlyMap<number, Doc>) => {
      if (!onSetDocs) return;
      const values = new Map<number, string | null>();
      for (const [row, next] of docs) {
        if (sameValue(next, getDoc(row))) continue;
        const index = row - newCount;
        values.set(row, index >= 0 && sameValue(next, getOriginal(row)) ? rows[index][0] : JSON.stringify(next));
      }
      if (values.size > 0) onSetDocs(values);
    },
    [onSetDocs, getDoc, getOriginal, newCount, rows]
  );

  const apply = useCallback(
    (targets: readonly Target[], text: string | null): MongoEditError | null => {
      let error: MongoEditError | null = null;
      const next = new Map<number, Doc>();
      for (const [row, paths] of groupByRow(targets)) {
        let doc = getDoc(row);
        for (const path of paths) {
          const type = editTypeOf(row, path);
          if (!type) continue;
          let value: MongoValue | undefined = null;
          if (text !== null) {
            // Phím Delete (chuỗi rỗng) chỉ có nghĩa với String.
            if (text === '' && type !== 'String') continue;
            value = parseInput(text, type);
            if (value === undefined) {
              error ??= { kind: 'value', value: text, type };
              continue;
            }
          }
          doc = setAt(doc, path, value);
        }
        next.set(row, doc);
      }
      commitDocs(next);
      return error;
    },
    [getDoc, editTypeOf, commitDocs]
  );

  const canAddField = useCallback(
    (row: number, path: MongoPath): boolean => {
      if (!hasEdit || isDeleted(row) || isLockedId(row, path)) return false;
      const doc = getDoc(row);
      return doc !== undefined && bsonType(getAt(doc, path)) === 'Document';
    },
    [hasEdit, isDeleted, isLockedId, getDoc]
  );

  const addField = useCallback(
    (row: number, parentPath: MongoPath, name: string, type: BsonType, text: string): MongoEditError | null => {
      if (!canAddField(row, parentPath)) return null;
      if (name.trim() === '' || name.startsWith('$')) return { kind: 'name' };
      const doc = getDoc(row);
      if (Object.hasOwn(getAt(doc, parentPath) as object, name)) return { kind: 'exists', name };
      let value: MongoValue | undefined;
      if (type === 'Null') value = null;
      else if (type === 'Document') value = {};
      else if (type === 'Array') value = [];
      else value = parseInput(text, type);
      if (value === undefined) return { kind: 'value', value: text, type };
      commitDocs(new Map([[row, setAt(doc, [...parentPath, name], value)]]));
      return null;
    },
    [canAddField, getDoc, commitDocs]
  );

  const canRemoveField = useCallback(
    (row: number, path: MongoPath): boolean => {
      if (!hasEdit || path.length < 1 || isDeleted(row) || isLockedId(row, path)) return false;
      const doc = getDoc(row);
      if (doc === undefined) return false;
      const parent = getAt(doc, path.slice(0, -1));
      return bsonType(parent) === 'Document' && Object.hasOwn(parent as object, path[path.length - 1]);
    },
    [hasEdit, isDeleted, isLockedId, getDoc]
  );

  const removeFields = useCallback(
    (targets: readonly Target[]) => {
      const next = new Map<number, Doc>();
      for (const [row, paths] of groupByRow(targets)) {
        let doc = getDoc(row);
        // Đường dẫn có tổ tiên đã bị xoá trong cùng lần thì `removeAt` không còn gì để bỏ.
        for (const path of paths) if (canRemoveField(row, path)) doc = removeAt(doc, path);
        next.set(row, doc);
      }
      commitDocs(next);
    },
    [getDoc, canRemoveField, commitDocs]
  );

  return useMemo(
    () => ({
      count: newCount + rows.length,
      newCount,
      getDoc,
      getOriginal,
      stateOf,
      childrenOf,
      editTypeOf,
      apply,
      canAddField,
      addField,
      canRemoveField,
      removeFields,
    }),
    [
      newCount,
      rows.length,
      getDoc,
      getOriginal,
      stateOf,
      childrenOf,
      editTypeOf,
      apply,
      canAddField,
      addField,
      canRemoveField,
      removeFields,
    ]
  );
}

export type MongoDocs = ReturnType<typeof useMongoDocs>;
