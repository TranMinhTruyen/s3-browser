import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GridEdit } from '@/components/display/dataGrid/useGridEdit';
import { type MongoDocs, useMongoDocs } from '@/components/display/mongoView/useMongoDocs';
import { makeGridEdit } from '@/test/_helpers/dataGrid';

const OID = '507f1f77bcf86cd799439011';
const oid = (n: number) => ({ $oid: `${OID.slice(0, 23)}${n}` });
const int = (n: number) => ({ $numberInt: String(n) });
const raw = (o: unknown) => JSON.stringify(o);

const DOC0 = {
  _id: oid(0),
  name: 'a',
  qty: int(5),
  tags: ['x', 'y'],
  sub: { k: 'v' },
  n: null,
  bin: { $binary: { base64: 'AA==', subType: '00' } },
};
const DOC1 = { _id: oid(1), name: 'b', qty: int(6), tags: ['z'], sub: {}, extra: true };
const rowsOf = (...docs: unknown[]): (string | null)[][] => docs.map(d => [raw(d)]);

type Props = {
  rows: (string | null)[][];
  edit?: GridEdit;
  onSetDocs?: (values: ReadonlyMap<number, string | null>) => void;
};
/** `onSetDocs` là spy chung của mỗi lần setup; trả kèm để assert. */
const setup = (rows: (string | null)[][], edit?: GridEdit) => {
  const onSetDocs = vi.fn();
  const hook = renderHook((props: Props) => useMongoDocs({ ...props, onSetDocs }), {
    initialProps: { rows, edit } as Props,
  });
  return { ...hook, onSetDocs };
};
const names = (docs: MongoDocs, path: string[] = []) => docs.childrenOf(path).map(c => c.label);

afterEach(() => vi.restoreAllMocks());

describe('useMongoDocs documents', () => {
  it('parses each loaded row, treating NULL, invalid JSON and missing rows as no document', () => {
    const { result } = setup([[raw({ a: 1 })], [null], ['not json'], []]);
    const d = result.current;
    expect(d.count).toBe(4);
    expect(d.newCount).toBe(0);
    expect(d.getDoc(0)).toEqual({ a: 1 });
    expect(d.getDoc(1)).toBeUndefined();
    expect(d.getDoc(2)).toBeUndefined();
    expect(d.getDoc(3)).toBeUndefined();
    expect(d.getDoc(99)).toBeUndefined();
    expect(d.getOriginal(0)).toEqual({ a: 1 });
  });

  it('puts new rows first, with an empty document for NULL, and edited text over the loaded one', () => {
    const edit = makeGridEdit({
      newRows: [[null], [raw({ n: 1 })], ['bad']],
      edited: new Map([
        [0, new Map([[0, raw({ a: 2 })]])],
        [1, new Map<number, string | null>([[0, null]])],
      ]),
    });
    const { result } = setup(rowsOf({ a: 1 }, { a: 3 }, { a: 4 }), edit);
    const d = result.current;
    expect(d.count).toBe(6);
    expect(d.newCount).toBe(3);
    expect(d.getDoc(0)).toEqual({});
    expect(d.getDoc(1)).toEqual({ n: 1 });
    expect(d.getDoc(2)).toBeUndefined();
    expect(d.getDoc(3)).toEqual({ a: 2 });
    expect(d.getDoc(4)).toBeUndefined();
    expect(d.getDoc(5)).toEqual({ a: 4 });
    expect(d.getOriginal(0)).toBeUndefined();
    expect(d.getOriginal(3)).toEqual({ a: 1 });
  });

  it('reports the state of a row: new, deleted over edited, edited, or none', () => {
    const edit = makeGridEdit({
      newRows: [[null]],
      edited: new Map([
        [0, new Map([[0, raw({ a: 2 })]])],
        [1, new Map([[0, raw({ a: 2 })]])],
      ]),
      deleted: new Set([1]),
    });
    const { result } = setup(rowsOf({ a: 1 }, { a: 1 }, { a: 1 }), edit);
    expect([0, 1, 2, 3].map(r => result.current.stateOf(r))).toEqual(['New', 'Edited', 'Deleted', undefined]);
    const view = setup(rowsOf({ a: 1 })).result.current;
    expect(view.stateOf(0)).toBeUndefined();
  });

  it('keeps the same API object while rows and edit do not change', () => {
    const edit = makeGridEdit();
    const rows = rowsOf({ a: 1 });
    const { result, rerender } = setup(rows, edit);
    const first = result.current;
    rerender({ rows, edit });
    expect(result.current).toBe(first);
  });
});

describe('useMongoDocs childrenOf', () => {
  it('lists the keys in the order they appear and moves _id to the front', () => {
    const { result } = setup(rowsOf({ name: 'a' }, { _id: oid(1), name: 'b', age: 1 }));
    expect(names(result.current)).toEqual(['_id', 'name', 'age']);
    const cols = result.current.childrenOf([]);
    expect(cols[0]).toMatchObject({ id: '["_id"]', path: ['_id'], type: 'ObjectId', container: false });
  });

  it('keeps _id in place when it is already first and does not move it below the root', () => {
    const { result } = setup(rowsOf({ _id: oid(1), b: 1, c: { _id: 1, a: 1 } }));
    expect(names(result.current)).toEqual(['_id', 'b', 'c']);
    expect(names(result.current, ['c'])).toEqual(['c._id', 'c.a']);
  });

  it('lists array children by index up to the longest array', () => {
    const { result } = setup(rowsOf({ l: [1] }, { l: [1, 2, 3] }));
    expect(names(result.current, ['l'])).toEqual(['l.0', 'l.1', 'l.2']);
  });

  it('is empty for scalars, missing paths and an empty collection', () => {
    const { result } = setup(rowsOf({ s: 'x' }));
    expect(names(result.current, ['s'])).toEqual([]);
    expect(names(result.current, ['nope'])).toEqual([]);
    expect(setup([]).result.current.childrenOf([])).toEqual([]);
  });

  it('takes the first type that is not Null and marks containers', () => {
    const { result } = setup(
      rowsOf({ a: null, b: 's', c: {}, d: null }, { a: 5, b: { x: 1 }, c: [1], d: null }, { a: 'z', d: {} })
    );
    const byLabel = Object.fromEntries(result.current.childrenOf([]).map(c => [c.label, c]));
    expect(byLabel.a).toMatchObject({ type: 'Int32', container: false });
    // String sau đó có Document: kiểu giữ String nhưng cột mở rộng được.
    expect(byLabel.b).toMatchObject({ type: 'String', container: true });
    expect(byLabel.c).toMatchObject({ type: 'Document', container: true });
    expect(byLabel.d).toMatchObject({ type: 'Document', container: true });
  });

  it('returns the same array while nothing changes and scans only the new rows after a page load', () => {
    const rows = rowsOf({ a: 1 }, { a: 2 }, { a: 3 });
    const { result, rerender } = setup(rows);
    const parse = vi.spyOn(JSON, 'parse');
    const first = result.current.childrenOf([]);
    expect(parse).toHaveBeenCalledTimes(3);
    expect(result.current.childrenOf([])).toBe(first);

    const more = [...rows, ...rowsOf({ a: 4, b: 1 }, { a: 5 })];
    rerender({ rows: more });
    parse.mockClear();
    const next = result.current.childrenOf([]);
    expect(parse).toHaveBeenCalledTimes(2);
    expect(next.map(c => c.label)).toEqual(['a', 'b']);
    expect(next).not.toBe(first);

    // Trang mới không thêm khoá: danh sách giữ nguyên identity.
    rerender({ rows: [...more, ...rowsOf({ a: 6 })] });
    expect(result.current.childrenOf([])).toBe(next);
  });

  it('rescans from scratch when the first row changes or there are fewer rows than scanned', () => {
    const { result, rerender } = setup(rowsOf({ a: 1 }, { b: 1 }));
    expect(names(result.current)).toEqual(['a', 'b']);
    rerender({ rows: rowsOf({ c: 1 }) });
    expect(names(result.current)).toEqual(['c']);

    const head = [raw({ x: 1 })];
    rerender({ rows: [head, [raw({ y: 1 })]] });
    expect(names(result.current)).toEqual(['x', 'y']);
    rerender({ rows: [head] });
    expect(names(result.current)).toEqual(['x']);
  });

  it('adds keys that exist only in new or edited documents, after the loaded keys', () => {
    const edit = makeGridEdit({
      newRows: [[raw({ fresh: 1, name: 'z' })]],
      edited: new Map([[0, new Map([[0, raw({ name: 'a', added: 2 })]])]]),
    });
    const loaded = rowsOf({ name: 'a' });
    const { result, rerender } = setup(loaded, edit);
    const merged = result.current.childrenOf([]);
    expect(merged.map(c => c.label)).toEqual(['name', 'fresh', 'added']);
    // Cùng editDocs: giữ identity.
    expect(result.current.childrenOf([])).toBe(merged);

    // Không còn document mới/đã sửa: về tập cột của dữ liệu đã tải.
    rerender({ rows: loaded, edit: makeGridEdit() });
    expect(names(result.current)).toEqual(['name']);
  });

  it('returns the loaded columns untouched when edited documents add no key', () => {
    const edit = makeGridEdit({ newRows: [[raw({ name: 'x' })]] });
    const rows = rowsOf({ name: 'a' });
    const { result } = setup(rows, edit);
    const first = result.current.childrenOf([]);
    expect(first.map(c => c.label)).toEqual(['name']);
    expect(result.current.childrenOf([])).toBe(first);
  });

  it('puts _id first when a new document brings it', () => {
    const edit = makeGridEdit({ newRows: [[raw({ _id: oid(9) })]] });
    const { result } = setup(rowsOf({ a: 1 }), edit);
    expect(names(result.current)).toEqual(['_id', 'a']);
  });

  it('ignores edited or new documents that are not documents', () => {
    const edit = makeGridEdit({
      newRows: [['bad']],
      edited: new Map([[0, new Map<number, string | null>([[0, null]])]]),
    });
    const { result } = setup(rowsOf({ a: 1 }), edit);
    expect(names(result.current)).toEqual(['a']);
  });
});

describe('useMongoDocs editTypeOf', () => {
  const rows = rowsOf(DOC0, DOC1, { _id: oid(2), name: 'c', bin: 1, sub: { k: 'v' } });
  const type = (d: MongoDocs, row: number, ...path: string[]) => d.editTypeOf(row, path);

  it('is null without edit', () => {
    expect(type(setup(rows).result.current, 0, 'name')).toBeNull();
  });

  it('gives the type of a leaf, including array items', () => {
    const d = setup(rows, makeGridEdit()).result.current;
    expect(type(d, 0, 'name')).toBe('String');
    expect(type(d, 0, 'qty')).toBe('Int32');
    expect(type(d, 0, 'tags', '1')).toBe('String');
    expect(type(d, 0, 'sub', 'k')).toBe('String');
  });

  it('is null for _id of a loaded row, containers, unsupported types and unknown rows', () => {
    const d = setup(rows, makeGridEdit()).result.current;
    expect(type(d, 0, '_id')).toBeNull();
    expect(type(d, 0, 'tags')).toBeNull();
    expect(type(d, 0, 'sub')).toBeNull();
    expect(type(d, 0, 'bin')).toBeNull();
    expect(type(d, 99, 'name')).toBeNull();
  });

  it('is null for a row without a document, for deleted rows and for a path through a scalar', () => {
    const edit = makeGridEdit({ deleted: new Set([1]) });
    const d = setup([...rows, ['bad']], edit).result.current;
    expect(type(d, 3, 'name')).toBeNull();
    expect(type(d, 1, 'name')).toBeNull();
    expect(type(d, 0, 'name', 'x')).toBeNull();
  });

  it('is null for an array index out of range or not numeric', () => {
    const d = setup(rows, makeGridEdit()).result.current;
    expect(type(d, 0, 'tags', '5')).toBeNull();
    expect(type(d, 0, 'tags', 'x')).toBeNull();
  });

  it('uses the column type for a Null or missing leaf, String when the column is only Null', () => {
    const d = setup(rows, makeGridEdit()).result.current;
    // `n` luôn Null -> String; `extra` có ở hàng 1 (Boolean) thiếu ở hàng 0.
    expect(type(d, 0, 'n')).toBe('String');
    expect(type(d, 0, 'extra')).toBe('Boolean');
    expect(type(d, 0, 'brandNew')).toBe('String');
    // Cột kiểu không sửa được: ô thiếu cũng không sửa được.
    expect(type(d, 1, 'bin')).toBeNull();
  });

  it('allows a missing leaf under a Document column and nothing under a missing or scalar column', () => {
    const d = setup(rowsOf({ sub: { k: 'v' } }, {}, { m: 1 }), makeGridEdit()).result.current;
    expect(type(d, 1, 'sub', 'k')).toBe('String');
    expect(type(d, 1, 'ghost', 'k')).toBeNull();
    expect(type(d, 2, 'm', 'k')).toBeNull();
  });

  it('allows _id of a new row', () => {
    const edit = makeGridEdit({ newRows: [[null]] });
    const d = setup(rows, edit).result.current;
    expect(type(d, 0, '_id')).toBe('ObjectId');
    expect(type(d, 1, '_id')).toBeNull();
  });
});

describe('useMongoDocs apply', () => {
  const rows = rowsOf(DOC0, DOC1);

  it('sends the document with the new value in one onSetDocs call for all rows', () => {
    const edit = makeGridEdit();
    const { result, onSetDocs } = setup(rows, edit);
    const error = result.current.apply(
      [
        { row: 0, path: ['name'] },
        { row: 0, path: ['qty'] },
      ],
      '7'
    );
    expect(error).toBeNull();
    expect(onSetDocs).toHaveBeenCalledTimes(1);
    // `name` nhận chuỗi '7'; `qty` Int32 nhận thẻ canonical.
    expect(onSetDocs).toHaveBeenCalledWith(new Map([[0, raw({ ...DOC0, name: '7', qty: int(7) })]]));
  });

  it('sends the original text when the value returns to the original, and nothing for an unchanged value', () => {
    const edit = makeGridEdit();
    const { result, rerender, onSetDocs } = setup(rows, edit);
    result.current.apply([{ row: 0, path: ['name'] }], 'a');
    expect(onSetDocs).not.toHaveBeenCalled();

    result.current.apply([{ row: 0, path: ['qty'] }], '6');
    const changed = raw({ ...DOC0, qty: int(6) });
    expect(onSetDocs).toHaveBeenLastCalledWith(new Map([[0, changed]]));

    const edited = makeGridEdit({ edited: new Map([[0, new Map([[0, changed]])]]) });
    rerender({ rows, edit: edited });
    result.current.apply([{ row: 0, path: ['qty'] }], '5');
    expect(onSetDocs).toHaveBeenLastCalledWith(new Map([[0, rows[0][0]]]));
  });

  it('sends the serialized document for a new row', () => {
    const edit = makeGridEdit({ newRows: [[raw({ a: 'x' })]] });
    const { result, onSetDocs } = setup(rows, edit);
    result.current.apply([{ row: 0, path: ['a'] }], 'y');
    expect(onSetDocs).toHaveBeenCalledWith(new Map([[0, raw({ a: 'y' })]]));
  });

  it('sets Null for a null text and skips paths that cannot be edited', () => {
    const edit = makeGridEdit();
    const { result, onSetDocs } = setup(rows, edit);
    result.current.apply(
      [
        { row: 0, path: ['name'] },
        { row: 0, path: ['_id'] },
        { row: 0, path: ['tags'] },
      ],
      null
    );
    expect(onSetDocs).toHaveBeenCalledTimes(1);
    expect(onSetDocs).toHaveBeenCalledWith(new Map([[0, raw({ ...DOC0, name: null })]]));
  });

  it('treats an empty text as the empty String but ignores it for other types', () => {
    const edit = makeGridEdit();
    const { result, onSetDocs } = setup(rows, edit);
    expect(result.current.apply([{ row: 0, path: ['qty'] }], '')).toBeNull();
    expect(onSetDocs).not.toHaveBeenCalled();
    result.current.apply([{ row: 0, path: ['name'] }], '');
    expect(onSetDocs).toHaveBeenCalledWith(new Map([[0, raw({ ...DOC0, name: '' })]]));
  });

  it('returns the first invalid value but still applies the valid targets', () => {
    const edit = makeGridEdit();
    const { result, onSetDocs } = setup(rows, edit);
    const error = result.current.apply(
      [
        { row: 0, path: ['qty'] },
        { row: 0, path: ['name'] },
        { row: 1, path: ['qty'] },
      ],
      'abc'
    );
    expect(error).toEqual({ kind: 'value', value: 'abc', type: 'Int32' });
    // Hàng 1 chỉ có đích sai nên không đổi gì.
    expect(onSetDocs).toHaveBeenCalledTimes(1);
    expect(onSetDocs).toHaveBeenCalledWith(new Map([[0, raw({ ...DOC0, name: 'abc' })]]));
  });

  it('does nothing without edit', () => {
    const { result } = setup(rows);
    expect(result.current.apply([{ row: 0, path: ['name'] }], 'x')).toBeNull();
  });
});

describe('useMongoDocs add and remove fields', () => {
  const rows = rowsOf(DOC0, DOC1);
  const NESTED = { _id: oid(5), a: { b: { c: 1 } }, arr: [1], s: 's' };

  it('canAddField: Documents yes; Array, scalar, missing, _id, deleted and no edit no', () => {
    const edit = makeGridEdit({ deleted: new Set([1]), newRows: [] });
    const { result } = setup(rowsOf(NESTED, NESTED, 'bad'), edit);
    const d = result.current;
    expect(d.canAddField(0, [])).toBe(true);
    expect(d.canAddField(0, ['a', 'b'])).toBe(true);
    expect(d.canAddField(0, ['arr'])).toBe(false);
    expect(d.canAddField(0, ['s'])).toBe(false);
    expect(d.canAddField(0, ['zzz'])).toBe(false);
    expect(d.canAddField(0, ['_id'])).toBe(false);
    expect(d.canAddField(1, [])).toBe(false);
    expect(d.canAddField(2, [])).toBe(false);
    expect(setup(rowsOf(NESTED)).result.current.canAddField(0, [])).toBe(false);
  });

  it('canAddField is true for a Document _id of a new row', () => {
    const edit = makeGridEdit({ newRows: [[raw({ _id: { x: 1 } })]] });
    expect(setup(rowsOf(NESTED), edit).result.current.canAddField(0, ['_id'])).toBe(true);
  });

  it.each([
    ['empty name', '', 'String', 'x', { kind: 'name' }],
    ['blank name', '  ', 'String', 'x', { kind: 'name' }],
    ['name starting with $', '$x', 'String', 'x', { kind: 'name' }],
    ['existing name', 'name', 'String', 'x', { kind: 'exists', name: 'name' }],
    ['bad Int32', 'f', 'Int32', 'abc', { kind: 'value', value: 'abc', type: 'Int32' }],
  ] as const)('addField rejects %s', (_n, name, type, text, expected) => {
    const edit = makeGridEdit();
    const { result, onSetDocs } = setup(rows, edit);
    expect(result.current.addField(0, [], name, type, text)).toEqual(expected);
    expect(onSetDocs).not.toHaveBeenCalled();
  });

  it.each([
    ['String', 'hello', 'hello'],
    ['Int32', '7', int(7)],
    ['Null', 'ignored', null],
    ['Document', 'ignored', {}],
    ['Array', 'ignored', []],
  ] as const)('addField adds a %s field at the end of the document', (type, text, value) => {
    const edit = makeGridEdit();
    const { result, onSetDocs } = setup(rows, edit);
    expect(result.current.addField(0, [], 'rating', type, text)).toBeNull();
    expect(onSetDocs).toHaveBeenCalledWith(new Map([[0, raw({ ...DOC0, rating: value })]]));
    const sent = JSON.parse((onSetDocs.mock.calls[0][0] as Map<number, string>).get(0) as string);
    expect(Object.keys(sent).at(-1)).toBe('rating');
  });

  it('addField accepts a name with a dot and nests under a Document path', () => {
    const edit = makeGridEdit();
    const { result, onSetDocs } = setup(rowsOf(NESTED), edit);
    result.current.addField(0, ['a'], 'x.y', 'Boolean', 'true');
    expect(onSetDocs).toHaveBeenCalledWith(new Map([[0, raw({ ...NESTED, a: { ...NESTED.a, 'x.y': true } })]]));
  });

  it('addField does nothing where a field cannot be added', () => {
    const edit = makeGridEdit();
    const { result, onSetDocs } = setup(rows, edit);
    expect(result.current.addField(0, ['tags'], 'x', 'String', 'v')).toBeNull();
    expect(result.current.addField(0, ['_id'], 'x', 'String', 'v')).toBeNull();
    expect(onSetDocs).not.toHaveBeenCalled();
  });

  it('adding a field then removing it sends the original text back', () => {
    const edit = makeGridEdit();
    const { result, rerender, onSetDocs } = setup(rows, edit);
    result.current.addField(0, [], 'rating', 'Int32', '7');
    const added = raw({ ...DOC0, rating: int(7) });
    expect(onSetDocs).toHaveBeenLastCalledWith(new Map([[0, added]]));

    const edited = makeGridEdit({ edited: new Map([[0, new Map([[0, added]])]]) });
    rerender({ rows, edit: edited });
    result.current.removeFields([{ row: 0, path: ['rating'] }]);
    expect(onSetDocs).toHaveBeenLastCalledWith(new Map([[0, rows[0][0]]]));
  });

  it('canRemoveField: document keys yes; _id of a loaded row, array items, missing keys, root, deleted no', () => {
    const edit = makeGridEdit({ deleted: new Set([1]), newRows: [] });
    const { result } = setup(rowsOf(NESTED, NESTED, 'bad'), edit);
    const d = result.current;
    expect(d.canRemoveField(0, ['s'])).toBe(true);
    expect(d.canRemoveField(0, ['a', 'b', 'c'])).toBe(true);
    expect(d.canRemoveField(0, ['_id'])).toBe(false);
    expect(d.canRemoveField(0, ['arr', '0'])).toBe(false);
    expect(d.canRemoveField(0, ['zzz'])).toBe(false);
    expect(d.canRemoveField(0, [])).toBe(false);
    expect(d.canRemoveField(1, ['s'])).toBe(false);
    expect(d.canRemoveField(2, ['s'])).toBe(false);
    expect(setup(rowsOf(NESTED)).result.current.canRemoveField(0, ['s'])).toBe(false);
  });

  it('removeFields sends one document per row, skips fields that cannot go, and handles parent plus child', () => {
    const edit = makeGridEdit();
    const { result, onSetDocs } = setup(rowsOf(NESTED, NESTED), edit);
    result.current.removeFields([
      { row: 0, path: ['s'] },
      { row: 0, path: ['_id'] },
      { row: 0, path: ['a'] },
      { row: 0, path: ['a', 'b'] },
      { row: 1, path: ['nope'] },
    ]);
    expect(onSetDocs).toHaveBeenCalledTimes(1);
    expect(onSetDocs).toHaveBeenCalledWith(new Map([[0, raw({ _id: NESTED._id, arr: [1] })]]));
  });
});

describe('useMongoDocs commitDocs and editedCache', () => {
  const rows = rowsOf(DOC0, DOC1);

  it('apply on several rows calls onSetDocs once with every changed row, skipping unchanged ones', () => {
    const { result, onSetDocs } = setup(rowsOf(DOC0, DOC1, DOC0), makeGridEdit());
    result.current.apply(
      [
        { row: 0, path: ['name'] },
        { row: 1, path: ['name'] },
        { row: 2, path: ['name'] },
      ],
      'a'
    );
    // Hàng 0 và 2 đã là 'a' nên không gửi; chỉ hàng 1.
    expect(onSetDocs).toHaveBeenCalledTimes(1);
    expect(onSetDocs).toHaveBeenCalledWith(new Map([[1, raw({ ...DOC1, name: 'a' })]]));

    result.current.apply(
      [
        { row: 0, path: ['name'] },
        { row: 1, path: ['name'] },
      ],
      'q'
    );
    expect(onSetDocs).toHaveBeenCalledTimes(2);
    expect(onSetDocs).toHaveBeenLastCalledWith(
      new Map([
        [0, raw({ ...DOC0, name: 'q' })],
        [1, raw({ ...DOC1, name: 'q' })],
      ])
    );
  });

  it('removeFields on several rows calls onSetDocs once', () => {
    const { result, onSetDocs } = setup(rows, makeGridEdit());
    result.current.removeFields([
      { row: 0, path: ['extra'] },
      { row: 0, path: ['name'] },
      { row: 1, path: ['name'] },
    ]);
    expect(onSetDocs).toHaveBeenCalledTimes(1);
    const sent = onSetDocs.mock.calls[0][0] as Map<number, string>;
    expect([...sent.keys()]).toEqual([0, 1]);
    expect(JSON.parse(sent.get(0) as string)).not.toHaveProperty('name');
  });

  it('uses the grid row (new rows first) as the key and the serialized document for new rows', () => {
    const edit = makeGridEdit({ newRows: [[raw({ a: 'x' })]] });
    const { result, onSetDocs } = setup(rows, edit);
    result.current.apply(
      [
        { row: 0, path: ['a'] },
        { row: 1, path: ['name'] },
      ],
      'z'
    );
    expect(onSetDocs).toHaveBeenCalledWith(
      new Map([
        [0, raw({ a: 'z' })],
        [1, raw({ ...DOC0, name: 'z' })],
      ])
    );
  });

  it('does nothing when onSetDocs is not given', () => {
    const hook = renderHook(() => useMongoDocs({ rows, edit: makeGridEdit() }));
    expect(hook.result.current.apply([{ row: 0, path: ['name'] }], 'x')).toBeNull();
    expect(() => hook.result.current.removeFields([{ row: 0, path: ['name'] }])).not.toThrow();
  });

  it('parses only the edited rows whose text changed when `edited` gets a new identity', () => {
    const textA = raw({ ...DOC0, name: 'A' });
    const textB = raw({ ...DOC1, name: 'B' });
    const edited1 = new Map([
      [0, new Map<number, string | null>([[0, textA]])],
      [1, new Map<number, string | null>([[0, textB]])],
    ]);
    const { result, rerender } = setup(rows, makeGridEdit({ edited: edited1 }));
    const first0 = result.current.getDoc(0);
    const first1 = result.current.getDoc(1);
    expect(first0).toMatchObject({ name: 'A' });

    // Hàng 0 giữ chuỗi, hàng 1 đổi chuỗi; Map mới (identity khác).
    const textB2 = raw({ ...DOC1, name: 'B2' });
    const edited2 = new Map([
      [0, new Map<number, string | null>([[0, textA]])],
      [1, new Map<number, string | null>([[0, textB2]])],
    ]);
    const parse = vi.spyOn(JSON, 'parse');
    rerender({ rows, edit: makeGridEdit({ edited: edited2 }) });
    const doc0 = result.current.getDoc(0);
    const doc1 = result.current.getDoc(1);
    expect(parse.mock.calls.filter(([text]) => text === textA)).toHaveLength(0);
    expect(parse.mock.calls.filter(([text]) => text === textB2)).toHaveLength(1);
    // Hàng giữ chuỗi giữ nguyên identity document; hàng đổi chuỗi có document mới.
    expect(doc0).toBe(first0);
    expect(doc1).not.toBe(first1);
    expect(doc1).toMatchObject({ name: 'B2' });
  });

  it('re-parses a row when its edited text returns to NULL, then to the same text again', () => {
    const text = raw({ a: 1 });
    const { result, rerender } = setup(
      rowsOf({ a: 0 }),
      makeGridEdit({ edited: new Map([[0, new Map([[0, text]])]]) })
    );
    expect(result.current.getDoc(0)).toEqual({ a: 1 });
    rerender({
      rows: rowsOf({ a: 0 }),
      edit: makeGridEdit({ edited: new Map([[0, new Map<number, string | null>([[0, null]])]]) }),
    });
    expect(result.current.getDoc(0)).toBeUndefined();
    rerender({ rows: rowsOf({ a: 0 }), edit: makeGridEdit({ edited: new Map([[0, new Map([[0, text]])]]) }) });
    expect(result.current.getDoc(0)).toEqual({ a: 1 });
  });
});

describe('useMongoDocs parsing of edited documents', () => {
  const rows = rowsOf(...Array.from({ length: 100 }, (_, i) => ({ n: i })));
  const textOf = (i: number, value = 'edited') => raw({ n: i, [value]: true });
  const editOf = (texts: string[]) =>
    makeGridEdit({ edited: new Map(texts.map((text, i) => [i, new Map([[0, text]])])) });
  const timesParsed = (parse: { mock: { calls: unknown[][] } }, text: string) =>
    parse.mock.calls.filter(call => call[0] === text).length;

  it('RG-F2-03: editing the same document twice parses its text only when it changes', () => {
    const parse = vi.spyOn(JSON, 'parse');
    const first = textOf(0);
    const second = textOf(0, 'again');
    const other = textOf(1);
    const { result, rerender } = setup(rows, editOf([first]));
    expect(result.current.getDoc(0)).toEqual({ n: 0, edited: true });

    rerender({ rows, edit: editOf([first, other]) });
    expect(result.current.getDoc(0)).toEqual({ n: 0, edited: true });
    expect(timesParsed(parse, first)).toBe(1);

    rerender({ rows, edit: editOf([second, other]) });
    expect(result.current.getDoc(0)).toEqual({ n: 0, again: true });
    expect(result.current.getDoc(1)).toEqual({ n: 1, edited: true });
    expect(timesParsed(parse, second)).toBe(1);
    expect(timesParsed(parse, other)).toBe(1);
  });

  it('Q11: rolling back 100 edited documents drops their parsed copies', () => {
    const texts = Array.from({ length: 100 }, (_, i) => textOf(i));
    const parse = vi.spyOn(JSON, 'parse');
    const { result, rerender } = setup(rows, editOf(texts));
    expect(result.current.getDoc(99)).toEqual({ n: 99, edited: true });

    rerender({ rows, edit: makeGridEdit() });
    expect(result.current.getDoc(99)).toEqual({ n: 99 });

    parse.mockClear();
    rerender({ rows, edit: editOf(texts) });
    expect(result.current.getDoc(99)).toEqual({ n: 99, edited: true });
    // Bộ nhớ đệm đã trống nên chuỗi cũ phải được parse lại.
    expect(texts.filter(text => timesParsed(parse, text) === 1)).toHaveLength(100);
  });
});
