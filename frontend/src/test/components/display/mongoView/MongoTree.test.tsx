import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useCallback, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MONGO_DATE_TARGET } from '@/common/utils/dateTimeValue';
import type { GridEdit, GridPicker } from '@/components/display/dataGrid/useGridEdit';
import MongoTree from '@/components/display/mongoView/MongoTree';
import type { MongoEditError } from '@/components/display/mongoView/mongoValue';
import { useMongoDocs } from '@/components/display/mongoView/useMongoDocs';
import { showDateTimePickerModal } from '@/components/modals/lazyModals';
import { makeGridEdit } from '@/test/_helpers/dataGrid';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

type Options = {
  count: number;
  getScrollElement: () => unknown;
  getItemKey?: (index: number) => unknown;
  estimateSize: () => number;
  rangeExtractor?: (range: { startIndex: number; endIndex: number; overscan: number; count: number }) => number[];
};

// jsdom không có layout: virtualizer giả hiển thị `visible` mục đầu (mặc định mọi mục).
const virtual = vi.hoisted(() => ({
  visible: undefined as number | undefined,
  /** Virtualizer còn giữ một chỉ số vượt quá `count` (mục cũ sau khi danh sách ngắn lại). */
  stale: false,
  /** Cửa sổ hiển thị [đầu, cuối] đưa qua `rangeExtractor` của component (để kiểm tra node được ghim). */
  range: null as [number, number] | null,
}));

vi.mock('@tanstack/react-virtual', async () => {
  const { useRef } = await import('react');
  const actual = await vi.importActual<typeof import('@tanstack/react-virtual')>('@tanstack/react-virtual');
  return {
    defaultRangeExtractor: actual.defaultRangeExtractor,
    useVirtualizer: (options: Options) => {
      options.getScrollElement();
      const shown = Math.min(options.count, virtual.visible ?? options.count);
      const indexes =
        virtual.range && options.rangeExtractor
          ? options.rangeExtractor({
              startIndex: virtual.range[0],
              endIndex: Math.min(virtual.range[1], options.count - 1),
              overscan: 0,
              count: options.count,
            })
          : Array.from({ length: shown }, (_, i) => i);
      if (virtual.stale) indexes.push(options.count);
      const size = options.estimateSize();
      const items = indexes.map(index => ({
        key: options.getItemKey?.(index) ?? index,
        index,
        size,
        start: index * size,
      }));
      const instance = useRef({
        measure: vi.fn(),
        items,
        total: 0,
        getVirtualItems() {
          return this.items;
        },
        getTotalSize() {
          return this.total;
        },
      });
      instance.current.items = items;
      instance.current.total = options.count * size;
      return instance.current;
    },
  };
});

vi.mock('@/components/modals/lazyModals', () => ({ showDateTimePickerModal: vi.fn() }));

// Select của Mantine cần layout; thay bằng select gốc cùng giao diện onChange(value).
vi.mock('@/components/inputs/SelectInput', () => ({
  default: (props: { 'aria-label': string; data: string[]; value: string; onChange: (v: string | null) => void }) => (
    <select aria-label={props['aria-label']} value={props.value} onChange={e => props.onChange(e.target.value)}>
      {props.data.map(d => (
        <option key={d} value={d}>
          {d}
        </option>
      ))}
      <option value="">none</option>
    </select>
  ),
}));

const oid = (n: number) => ({ $oid: `${'507f1f77bcf86cd79943901'}${n}` });
const int = (n: number) => ({ $numberInt: String(n) });
const raw = (o: unknown) => JSON.stringify(o);

const D0 = { _id: oid(0), name: 'Ann', qty: int(5), meta: { city: 'X', tags: ['a', 'b'] }, note: null };
const D1 = { _id: oid(1), name: 'Bob', qty: int(6) };
const ROWS = [[raw(D0)], [raw(D1)]];

const LABELS = {
  documentSummary: (n: number) => `Doc ${n}`,
  arraySummary: (n: number) => `Arr ${n}`,
  tree: 'Documents',
  addField: 'Add field',
  deleteField: 'Delete field',
  fieldName: 'Field name',
  fieldValue: 'Value',
  fieldType: 'Type',
  cancel: 'Cancel',
};

type HarnessProps = {
  rows?: (string | null)[][];
  edit?: GridEdit;
  initial?: string[];
  hasMore?: boolean;
  loading?: boolean;
  onEndReached?: () => void;
  onEditError?: (e: MongoEditError) => void;
  onToggleNode?: (id: string) => void;
};

function Harness({ rows = ROWS, edit, initial = [], onToggleNode, onEditError = () => {}, ...rest }: HarnessProps) {
  // Như `TableDataView`: mỗi document đổi đi vào `onSetCell` của cột 0.
  const onSetDocs = useCallback(
    (values: ReadonlyMap<number, string | null>) => {
      for (const [row, value] of values) edit?.onSetCell(row, 0, value);
    },
    [edit]
  );
  const docs = useMongoDocs({ rows, edit, onSetDocs });
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(initial));
  const toggle = useCallback(
    (id: string) => {
      onToggleNode?.(id);
      setExpanded(prev => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    },
    [onToggleNode]
  );
  return (
    <MongoTree
      docs={docs}
      nullText="NULL"
      labels={LABELS}
      expanded={expanded}
      onToggleNode={toggle}
      edit={edit}
      onEditError={onEditError}
      {...rest}
    />
  );
}

const renderTree = (props: HarnessProps = {}) => renderWithProviders(<Harness {...props} />);
const node = (path: string, doc = 0) =>
  document.querySelector<HTMLElement>(`[role="treeitem"][data-doc="${doc}"][data-path="${path}"]`) as HTMLElement;
const root = (doc = 0) => node('', doc);
const valueOf = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-value]') as HTMLElement;
const typeOf = (el: HTMLElement) => el.querySelector('[data-type]')?.textContent;
const keyOf = (el: HTMLElement) => el.querySelector('span:nth-of-type(2)')?.textContent;
const editor = () => document.querySelector<HTMLInputElement>('[data-value] input');
const lastSet = (edit: GridEdit) => (edit.onSetCell as ReturnType<typeof vi.fn>).mock.calls.at(-1);
const L0 = (path: string) => `L0|${path}`;

describe('MongoTree', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    virtual.visible = undefined;
    virtual.stale = false;
    virtual.range = null;
  });

  describe('rendering', () => {
    it('shows one collapsed root node per document with its number, field count and type', () => {
      renderTree();
      expect(screen.getByRole('tree', { name: 'Documents' })).toBeInTheDocument();
      expect(screen.getAllByRole('treeitem')).toHaveLength(2);
      expect(root(0)).toHaveAttribute('aria-level', '1');
      expect(root(0)).toHaveAttribute('aria-expanded', 'false');
      expect(keyOf(root(0))).toBe('1');
      expect(valueOf(root(0))).toHaveTextContent('Doc 5');
      expect(valueOf(root(1))).toHaveTextContent('Doc 3');
      expect(typeOf(root(0))).toBe('Document');
    });

    it('shows nothing for an empty collection', () => {
      renderTree({ rows: [] });
      expect(screen.queryByRole('treeitem')).not.toBeInTheDocument();
    });

    it('shows a document that is not a document as an empty, non expandable node', () => {
      renderTree({ rows: [['bad'], [null]], initial: ['L0|[]', 'L1|[]'] });
      expect(valueOf(root(0))).toHaveTextContent('');
      expect(root(0)).not.toHaveAttribute('aria-expanded');
      expect(screen.getAllByRole('treeitem')).toHaveLength(2);
    });

    it('expands a root with the toggle and lists its keys with values and types', () => {
      const onToggleNode = vi.fn();
      renderTree({ onToggleNode });
      fireEvent.click(root(0).querySelector('[data-toggle]') as HTMLElement);
      expect(onToggleNode).toHaveBeenCalledWith('L0|[]');
      expect(root(0)).toHaveAttribute('aria-expanded', 'true');
      expect(node('name')).toHaveAttribute('aria-level', '2');
      expect(keyOf(node('name'))).toBe('name:');
      expect(valueOf(node('name'))).toHaveTextContent('Ann');
      expect(typeOf(node('name'))).toBe('String');
      expect(valueOf(node('qty'))).toHaveTextContent('5');
      expect(typeOf(node('qty'))).toBe('Int32');
      expect(valueOf(node('note'))).toHaveTextContent('NULL');
      expect(valueOf(node('note')).className).toContain('null');
      expect(typeOf(node('note'))).toBe('Null');
      expect(valueOf(node('meta'))).toHaveTextContent('Doc 2');
      expect(node('meta')).toHaveAttribute('aria-expanded', 'false');
      expect(node('name')).not.toHaveAttribute('aria-expanded');
    });

    it('expands nested Documents and Arrays, with index keys for arrays', () => {
      renderTree({ initial: [L0('[]'), L0('["meta"]'), L0('["meta","tags"]')] });
      expect(valueOf(node('meta.tags'))).toHaveTextContent('Arr 2');
      expect(keyOf(node('meta.tags.0'))).toBe('0:');
      expect(valueOf(node('meta.tags.1'))).toHaveTextContent('b');
      expect(node('meta.tags.1')).toHaveAttribute('aria-level', '4');
      // Node lá không có toggle hoạt động.
      fireEvent.click(node('meta.city').querySelector('[data-toggle]') as HTMLElement);
      expect(node('meta.city')).not.toHaveAttribute('aria-expanded');
    });

    it('shows no children for an expanded scalar node', () => {
      renderTree({ initial: [L0('[]'), L0('["name"]')] });
      expect(screen.getAllByRole('treeitem')).toHaveLength(2 + 5);
    });

    it('clips long values in the node and its tooltip', () => {
      renderTree({ rows: [[raw({ s: 'x'.repeat(1500) })]], initial: [L0('[]')] });
      expect(valueOf(node('s')).textContent).toHaveLength(200);
      expect(valueOf(node('s')).getAttribute('title')).toHaveLength(1000);
    });

    it('shows nothing for a virtual item past the end of the list', () => {
      virtual.stale = true;
      renderTree();
      expect(screen.getAllByRole('treeitem')).toHaveLength(2);
    });

    it('marks the state of the document root and only the changed value of an edited document', () => {
      const edit = makeGridEdit({
        newRows: [[raw({ name: 'Nia' })]],
        edited: new Map([[0, new Map([[0, raw({ ...D0, name: 'Zed' })]])]]),
        deleted: new Set([1]),
      });
      renderTree({ edit, initial: ['N0|[]', 'L0|[]'] });
      expect(root(0)).toHaveAttribute('data-state', 'new');
      expect(root(1)).toHaveAttribute('data-state', 'edited');
      expect(root(2)).toHaveAttribute('data-state', 'deleted');
      expect(node('name', 1)).not.toHaveAttribute('data-state');
      expect(valueOf(node('name', 1))).toHaveAttribute('data-edited', 'true');
      expect(valueOf(node('qty', 1))).not.toHaveAttribute('data-edited');
      expect(valueOf(root(1))).not.toHaveAttribute('data-edited');
    });

    it('shows the keys of the columns missing from a new document as empty nodes', () => {
      const edit = makeGridEdit({ newRows: [[null]] });
      renderTree({ edit, initial: ['N0|[]', 'N0|["meta"]'] });
      expect(keyOf(node('name'))).toBe('name:');
      expect(valueOf(node('name'))).toHaveTextContent('');
      expect(typeOf(node('name'))).toBe('');
      // `meta` thiếu: không có gì để mở.
      expect(node('meta.city')).toBeNull();
    });

    it('shows missing child keys of a Document that a new document does have', () => {
      const edit = makeGridEdit({ newRows: [[raw({ meta: {} })]] });
      renderTree({ edit, initial: ['N0|[]', 'N0|["meta"]'] });
      expect(keyOf(node('meta.city'))).toBe('city:');
      expect(valueOf(node('meta.city'))).toHaveTextContent('');
    });

    it('numbers new documents first and keeps loaded ones numbered after them', () => {
      renderTree({ edit: makeGridEdit({ newRows: [[null], [null]] }) });
      expect([0, 1, 2, 3].map(i => keyOf(root(i)))).toEqual(['1', '2', '3', '4']);
    });
  });

  describe('selection', () => {
    const selected = (edit: GridEdit) => (edit.onSelectionChange as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0];

    it('does nothing on click without edit', () => {
      renderTree();
      fireEvent.click(root(0));
      expect(root(0)).toHaveAttribute('aria-selected', 'false');
    });

    it('selects a document, replaces the selection by a plain click and toggles with Ctrl or Meta', () => {
      const edit = makeGridEdit();
      renderTree({ edit });
      fireEvent.click(root(0));
      expect(selected(edit)).toEqual([0]);
      expect(root(0)).toHaveAttribute('aria-selected', 'true');
      fireEvent.click(root(1));
      expect(selected(edit)).toEqual([1]);
      expect(root(0)).toHaveAttribute('aria-selected', 'false');
      fireEvent.click(root(0), { ctrlKey: true });
      expect(selected(edit)).toEqual([0, 1]);
      fireEvent.click(root(1), { metaKey: true });
      expect(selected(edit)).toEqual([0]);
    });

    it('selects a range with Shift from the last clicked document, or just one without an anchor', () => {
      const edit = makeGridEdit();
      renderTree({ edit, rows: [[raw({ a: 1 })], [raw({ a: 2 })], [raw({ a: 3 })]] });
      fireEvent.click(root(2), { shiftKey: true });
      expect(selected(edit)).toEqual([2]);
      fireEvent.click(root(0));
      fireEvent.click(root(2), { shiftKey: true });
      expect(selected(edit)).toEqual([0, 1, 2]);
    });

    it('selects the document of a child node and resets the selection when the new row count changes', () => {
      const edit = makeGridEdit();
      const { rerender } = renderTree({ edit, initial: ['L0|[]'] });
      fireEvent.click(node('name'));
      expect(selected(edit)).toEqual([0]);
      expect(root(0)).toHaveAttribute('aria-selected', 'true');
      vi.mocked(edit.onSelectionChange).mockClear();
      rerender(<Harness edit={edit} initial={['L0|[]']} />);
      expect(edit.onSelectionChange).not.toHaveBeenCalled();
      const withNew = { ...edit, newRows: [[null]] };
      rerender(<Harness edit={withNew} initial={['L0|[]']} />);
      expect(edit.onSelectionChange).toHaveBeenCalledWith([]);
      expect(screen.getAllByRole('treeitem')[0]).toHaveAttribute('aria-selected', 'false');
    });
  });

  describe('double click', () => {
    it('toggles a root or a container node and leaves a plain node alone without edit', () => {
      const onToggleNode = vi.fn();
      renderTree({ onToggleNode, initial: ['L0|[]'] });
      fireEvent.doubleClick(valueOf(node('name')));
      expect(onToggleNode).not.toHaveBeenCalled();
      expect(editor()).toBeNull();
      fireEvent.doubleClick(node('meta'));
      expect(onToggleNode).toHaveBeenLastCalledWith('L0|["meta"]');
      fireEvent.doubleClick(root(0));
      expect(onToggleNode).toHaveBeenLastCalledWith('L0|[]');
    });

    it('does not open an editor on a click outside the value, or on _id', () => {
      renderTree({ edit: makeGridEdit(), initial: ['L0|[]'] });
      fireEvent.doubleClick(node('name').querySelector('[data-type]') as HTMLElement);
      expect(editor()).toBeNull();
      fireEvent.doubleClick(valueOf(node('_id')));
      expect(editor()).toBeNull();
    });
  });

  describe('editing a value', () => {
    const open = (path: string, doc = 0) => {
      fireEvent.doubleClick(valueOf(node(path, doc)));
      return editor() as HTMLInputElement;
    };

    it('opens the editor with the shown text, focus and the caret at the end', () => {
      renderTree({ edit: makeGridEdit(), initial: ['L0|[]'] });
      const input = open('name');
      expect(input).toHaveValue('Ann');
      expect(input).toHaveFocus();
      expect(input.selectionStart).toBe(3);
    });

    it('Enter saves a changed text as the whole document', () => {
      const edit = makeGridEdit();
      renderTree({ edit, initial: ['L0|[]'] });
      const input = open('name');
      fireEvent.change(input, { target: { value: 'Zed' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(editor()).toBeNull();
      expect(edit.onSetCell).toHaveBeenCalledTimes(1);
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, name: 'Zed' })]);
    });

    it('Enter with an unchanged text and Escape save nothing', () => {
      const edit = makeGridEdit();
      renderTree({ edit, initial: ['L0|[]'] });
      fireEvent.keyDown(open('name'), { key: 'Enter' });
      const input = open('name');
      fireEvent.change(input, { target: { value: 'zzz' } });
      fireEvent.keyDown(input, { key: 'Escape' });
      expect(editor()).toBeNull();
      expect(edit.onSetCell).not.toHaveBeenCalled();
    });

    it('Ctrl+0 and Meta+0 set Null; other keys stay in the editor', () => {
      const edit = makeGridEdit();
      renderTree({ edit, initial: ['L0|[]'] });
      let input = open('name');
      fireEvent.keyDown(input, { key: 'ArrowLeft' });
      fireEvent.keyDown(input, { key: '1', ctrlKey: true });
      expect(editor()).toBe(input);
      fireEvent.keyDown(input, { key: '0', ctrlKey: true });
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, name: null })]);
      input = open('qty');
      fireEvent.keyDown(input, { key: '0', metaKey: true });
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, qty: null })]);
    });

    it('saves when the editor loses focus, once only', () => {
      const edit = makeGridEdit();
      renderTree({ edit, initial: ['L0|[]'] });
      const input = open('name');
      fireEvent.change(input, { target: { value: 'Blur' } });
      fireEvent.blur(input);
      fireEvent.blur(input);
      expect(edit.onSetCell).toHaveBeenCalledTimes(1);
    });

    it('reports an invalid value and saves nothing', () => {
      const edit = makeGridEdit();
      const onEditError = vi.fn();
      renderTree({ edit, onEditError, initial: ['L0|[]'] });
      const input = open('qty');
      fireEvent.change(input, { target: { value: 'abc' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(onEditError).toHaveBeenCalledWith({ kind: 'value', value: 'abc', type: 'Int32' });
      expect(edit.onSetCell).not.toHaveBeenCalled();
    });

    it('edits an Int32 into its canonical tag', () => {
      const edit = makeGridEdit();
      renderTree({ edit, initial: ['L0|[]'] });
      const input = open('qty');
      fireEvent.change(input, { target: { value: '8' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, qty: int(8) })]);
    });

    it('opens a Null value empty and saves nothing until something is typed', () => {
      const edit = makeGridEdit();
      renderTree({ edit, initial: ['L0|[]'] });
      let input = open('note');
      expect(input).toHaveValue('');
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(edit.onSetCell).not.toHaveBeenCalled();

      input = open('note');
      fireEvent.input(input, { target: { value: 'x' } });
      fireEvent.change(input, { target: { value: '' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, note: '' })]);
    });

    it('opens a missing value of a new document empty and creates the field on Enter', () => {
      const edit = makeGridEdit({ newRows: [[null]] });
      renderTree({ edit, initial: ['N0|[]'] });
      const input = open('name');
      expect(input).toHaveValue('');
      fireEvent.change(input, { target: { value: 'hi' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(lastSet(edit)).toEqual([0, 0, raw({ name: 'hi' })]);
    });

    it('does not open a second editor while one is open, nor on a deleted document', () => {
      const edit = makeGridEdit({ deleted: new Set([1]) });
      renderTree({ edit, initial: ['L0|[]', 'L1|[]'] });
      const input = open('name');
      fireEvent.doubleClick(valueOf(node('qty')));
      expect(document.querySelectorAll('[data-value] input')).toHaveLength(1);
      fireEvent.keyDown(input, { key: 'Escape' });
      fireEvent.doubleClick(valueOf(node('name', 1)));
      expect(editor()).toBeNull();
    });

    it('stops key events in the editor from reaching the tree', () => {
      renderTree({ edit: makeGridEdit(), initial: ['L0|[]'] });
      const input = open('name');
      const onKey = vi.fn();
      document.body.addEventListener('keydown', onKey);
      fireEvent.keyDown(input, { key: 'a' });
      document.body.removeEventListener('keydown', onKey);
      expect(onKey).not.toHaveBeenCalled();
      fireEvent.click(input);
      fireEvent.doubleClick(input);
      expect(editor()).toBe(input);
    });
  });

  describe('date/time picker button (R11)', () => {
    const pickerMock = vi.mocked(showDateTimePickerModal);
    const ms = Date.UTC(2024, 0, 2, 3, 4, 5, 678);
    const date = (value: number) => ({ $date: { $numberLong: String(value) } });
    const DD = { _id: oid(0), name: 'Ann', at: date(ms) };
    const DATE_ROWS = [[raw(DD)]];
    const picker = (): GridPicker => ({ label: 'Choose date or time', canPick: vi.fn(() => false), onPick: vi.fn() });
    const pickBtn = () => document.querySelector<HTMLElement>('[data-pick-value]');
    const open = (path: string) => {
      fireEvent.doubleClick(valueOf(node(path)));
      return editor() as HTMLInputElement;
    };
    const render = (extra: HarnessProps = {}) => {
      const edit = makeGridEdit({ picker: picker() });
      const onEditError = vi.fn();
      renderTree({ rows: DATE_ROWS, edit, onEditError, initial: ['L0|[]'], ...extra });
      return { edit, onEditError };
    };

    it('shows the button inside the value editor of a Date node only (RG-F23-06)', () => {
      render();
      const input = open('at');
      expect(input).toHaveValue('2024-01-02T03:04:05.678Z');
      expect(pickBtn()).not.toBeNull();
      expect(valueOf(node('at')).contains(pickBtn())).toBe(true);
      fireEvent.keyDown(input, { key: 'Escape' });
      expect(pickBtn()).toBeNull();
      open('name');
      expect(editor()).not.toBeNull();
      expect(pickBtn()).toBeNull();
    });

    it('shows no button without a picker in edit', () => {
      renderTree({ rows: DATE_ROWS, edit: makeGridEdit(), initial: ['L0|[]'] });
      open('at');
      expect(editor()).not.toBeNull();
      expect(pickBtn()).toBeNull();
    });

    it('shows no button for a Date node when the tree is not editable', () => {
      renderTree({ rows: DATE_ROWS, initial: ['L0|[]'] });
      fireEvent.doubleClick(valueOf(node('at')));
      expect(editor()).toBeNull();
      expect(pickBtn()).toBeNull();
    });

    it('has no button in the add-field form, even with type Date (RG-F23-06)', () => {
      render();
      fireEvent.click(document.querySelector('[data-add-field][data-path=""]') as HTMLElement);
      fireEvent.change(screen.getByRole('combobox', { name: 'Type' }), { target: { value: 'Date' } });
      expect(pickBtn()).toBeNull();
    });

    it('mouse down on the button keeps the editor; double click on it does not reopen or close the editor', () => {
      render();
      const input = open('at');
      expect(fireEvent.mouseDown(pickBtn() as HTMLElement)).toBe(false);
      fireEvent.doubleClick(pickBtn() as HTMLElement);
      expect(editor()).toBe(input);
      expect(input).toHaveFocus();
    });

    it('click closes the editor, opens the dialog with the typed text and writes the chosen date as $date', async () => {
      pickerMock.mockResolvedValue('2024-01-09T10:04:05.678Z');
      const { edit } = render();
      const input = open('at');
      fireEvent.change(input, { target: { value: '2024-01-02T03:04:05.678Z' } });
      fireEvent.click(pickBtn() as HTMLElement);

      expect(pickerMock).toHaveBeenCalledExactlyOnceWith({
        target: MONGO_DATE_TARGET,
        text: '2024-01-02T03:04:05.678Z',
      });
      expect(editor()).toBeNull();
      await waitFor(() => expect(edit.onSetCell).toHaveBeenCalledTimes(1));
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...DD, at: date(Date.UTC(2024, 0, 9, 10, 4, 5, 678)) })]);
    });

    it.each([
      ['cancelled', null],
      ['chunk failed to load', undefined],
    ])('writes nothing when the dialog is %s', async (_n, value) => {
      pickerMock.mockResolvedValue(value as never);
      const { edit, onEditError } = render();
      open('at');
      fireEvent.click(pickBtn() as HTMLElement);
      await waitFor(() => expect(pickerMock).toHaveBeenCalled());
      await act(async () => {});
      expect(edit.onSetCell).not.toHaveBeenCalled();
      expect(onEditError).not.toHaveBeenCalled();
    });

    it('reports onEditError (kind value) when the chosen text is not a date', async () => {
      pickerMock.mockResolvedValue('not-a-date');
      const { edit, onEditError } = render();
      open('at');
      fireEvent.click(pickBtn() as HTMLElement);
      await waitFor(() =>
        expect(onEditError).toHaveBeenCalledWith({ kind: 'value', value: 'not-a-date', type: 'Date' })
      );
      expect(edit.onSetCell).not.toHaveBeenCalled();
    });

    it('keeps Enter, Escape and blur on a Date node as before (typing by hand writes $date)', () => {
      const { edit } = render();
      let input = open('at');
      fireEvent.change(input, { target: { value: '2025-05-06T07:08:09.000Z' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...DD, at: date(Date.UTC(2025, 4, 6, 7, 8, 9)) })]);

      input = open('at');
      fireEvent.change(input, { target: { value: '2026-01-01T00:00:00.000Z' } });
      fireEvent.keyDown(input, { key: 'Escape' });
      expect(edit.onSetCell).toHaveBeenCalledTimes(1);
      expect(pickerMock).not.toHaveBeenCalled();
    });

    it('moves the button with the editor: only the node being edited shows it', () => {
      render({ rows: [[raw(DD)], [raw({ ...DD, _id: oid(1) })]] });
      open('at');
      expect(document.querySelectorAll('[data-pick-value]')).toHaveLength(1);
    });
  });

  describe('adding a field', () => {
    const plus = (path: string, doc = 0) =>
      document.querySelector<HTMLElement>(`[data-add-field][data-doc="${doc}"][data-path="${path}"]`) as HTMLElement;
    const form = () => document.querySelector<HTMLElement>('[data-add-form]') as HTMLElement;
    const nameInput = () => screen.getByRole('textbox', { name: 'Field name' });
    const valueInput = () => screen.getByRole('textbox', { name: 'Value' });

    it('has no plus without edit, and one at the end of every open editable Document with it', () => {
      const { unmount } = renderTree({ initial: ['L0|[]'] });
      expect(plus('')).toBeNull();
      unmount();
      renderTree({ edit: makeGridEdit(), initial: ['L0|[]', 'L0|["meta"]', 'L0|["meta","tags"]'] });
      expect(plus('')).not.toBeNull();
      expect(plus('meta')).not.toBeNull();
      expect(plus('meta.tags')).toBeNull();
      expect(plus('', 1)).toBeNull();
    });

    it('opens the form with a plus click and closes it again with Cancel or Escape', () => {
      renderTree({ edit: makeGridEdit(), initial: ['L0|[]'] });
      fireEvent.click(plus(''));
      expect(plus('')).toBeNull();
      expect(nameInput()).toHaveFocus();
      expect(screen.getByRole('combobox', { name: 'Type' })).toHaveValue('String');
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(form()).toBeNull();
      fireEvent.click(plus(''));
      fireEvent.keyDown(nameInput(), { key: 'Escape' });
      expect(form()).toBeNull();
    });

    it('Enter in an input confirms: adds the field at the end and closes the form', () => {
      const edit = makeGridEdit();
      renderTree({ edit, initial: ['L0|[]'] });
      fireEvent.click(plus(''));
      fireEvent.change(nameInput(), { target: { value: 'rating' } });
      fireEvent.change(valueInput(), { target: { value: 'top' } });
      fireEvent.keyDown(valueInput(), { key: 'Enter' });
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, rating: 'top' })]);
      expect(form()).toBeNull();
    });

    it('ignores other keys in the inputs without leaking events to the tree', () => {
      renderTree({ edit: makeGridEdit(), initial: ['L0|[]'] });
      fireEvent.click(plus(''));
      fireEvent.keyDown(nameInput(), { key: 'a' });
      fireEvent.click(form());
      fireEvent.doubleClick(form());
      fireEvent.mouseDown(form());
      expect(form()).not.toBeNull();
    });

    it('adds a typed Int32 with the check button, nested under the Document of the plus', () => {
      const edit = makeGridEdit();
      renderTree({ edit, initial: ['L0|[]', 'L0|["meta"]'] });
      fireEvent.click(plus('meta'));
      fireEvent.change(nameInput(), { target: { value: 'zip' } });
      fireEvent.change(screen.getByRole('combobox', { name: 'Type' }), { target: { value: 'Int32' } });
      fireEvent.change(valueInput(), { target: { value: '7' } });
      fireEvent.click(document.querySelector('[data-add-confirm]') as HTMLElement);
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, meta: { ...D0.meta, zip: int(7) } })]);
    });

    it('disables the value input for Null, Document and Array and ignores an empty type choice', () => {
      renderTree({ edit: makeGridEdit(), initial: ['L0|[]'] });
      fireEvent.click(plus(''));
      const type = screen.getByRole('combobox', { name: 'Type' });
      for (const t of ['Null', 'Document', 'Array']) {
        fireEvent.change(type, { target: { value: t } });
        expect(valueInput()).toBeDisabled();
      }
      fireEvent.change(type, { target: { value: '' } });
      expect(valueInput()).toBeDisabled();
      fireEvent.change(type, { target: { value: 'Boolean' } });
      expect(valueInput()).toBeEnabled();
    });

    it('reports a bad name, a duplicate name and a bad value, keeping the form open', () => {
      const edit = makeGridEdit();
      const onEditError = vi.fn();
      renderTree({ edit, onEditError, initial: ['L0|[]'] });
      fireEvent.click(plus(''));
      fireEvent.keyDown(nameInput(), { key: 'Enter' });
      expect(onEditError).toHaveBeenLastCalledWith({ kind: 'name' });
      fireEvent.change(nameInput(), { target: { value: 'name' } });
      fireEvent.keyDown(nameInput(), { key: 'Enter' });
      expect(onEditError).toHaveBeenLastCalledWith({ kind: 'exists', name: 'name' });
      fireEvent.change(nameInput(), { target: { value: 'age' } });
      fireEvent.change(screen.getByRole('combobox', { name: 'Type' }), { target: { value: 'Int64' } });
      fireEvent.change(valueInput(), { target: { value: 'x' } });
      fireEvent.keyDown(valueInput(), { key: 'Enter' });
      expect(onEditError).toHaveBeenLastCalledWith({ kind: 'value', value: 'x', type: 'Int64' });
      expect(form()).not.toBeNull();
      expect(edit.onSetCell).not.toHaveBeenCalled();
    });

    it('closes an open form when the number of new rows changes', () => {
      const edit = makeGridEdit();
      const { rerender } = renderTree({ edit, initial: ['L0|[]'] });
      fireEvent.click(plus(''));
      expect(form()).not.toBeNull();
      rerender(<Harness edit={{ ...edit, newRows: [[null]] }} initial={['L0|[]']} />);
      expect(form()).toBeNull();
    });
  });

  describe('removing a field', () => {
    const remove = (path: string, doc = 0) => node(path, doc).querySelector('[data-remove-field]') as HTMLElement;

    it('offers the button for fields of a Document only, not for roots, _id or array items', () => {
      renderTree({ edit: makeGridEdit(), initial: ['L0|[]', 'L0|["meta"]', 'L0|["meta","tags"]'] });
      expect(remove('name')).not.toBeNull();
      expect(remove('meta.city')).not.toBeNull();
      expect(remove('')).toBeNull();
      expect(remove('_id')).toBeNull();
      expect(remove('meta.tags.0')).toBeNull();
      expect(remove('name')).toHaveAttribute('aria-label', 'Delete field');
    });

    it('has no button without edit', () => {
      renderTree({ initial: ['L0|[]'] });
      expect(remove('name')).toBeNull();
    });

    it('removes the field from the document without selecting or editing the row', () => {
      const edit = makeGridEdit();
      renderTree({ edit, initial: ['L0|[]'] });
      fireEvent.mouseDown(remove('name'));
      fireEvent.doubleClick(remove('name'));
      expect(editor()).toBeNull();
      fireEvent.click(remove('name'));
      const { name: _n, ...rest } = D0;
      expect(lastSet(edit)).toEqual([0, 0, raw(rest)]);
      expect(edit.onSelectionChange).not.toHaveBeenCalled();
    });
  });

  describe('pinning the node being edited (B5)', () => {
    const docs = Array.from({ length: 30 }, (_, i) => [raw({ _id: oid(i % 10), name: `n${i}` })]);

    it('keeps the editor mounted when the window scrolls far away, and drops the node after it closes', () => {
      const edit = makeGridEdit();
      virtual.range = [0, 3];
      const { rerender } = renderTree({ rows: docs, edit, initial: ['L0|[]'] });
      fireEvent.doubleClick(valueOf(node('name', 0)));
      const input = editor() as HTMLInputElement;
      expect(input).toHaveValue('n0');
      fireEvent.change(input, { target: { value: 'typed' } });

      // Cửa sổ nhảy tới các document cuối: node đang sửa vẫn còn trong DOM với input và chữ đang gõ.
      virtual.range = [25, 29];
      rerender(<Harness rows={docs} edit={edit} initial={['L0|[]']} />);
      expect(node('name', 0)).not.toBeNull();
      expect(editor()).toHaveValue('typed');
      expect(root(0)).toBeNull();
      expect(root(26)).not.toBeNull();

      fireEvent.keyDown(editor() as HTMLInputElement, { key: 'Enter' });
      expect(lastSet(edit)).toEqual([0, 0, raw({ _id: oid(0), name: 'typed' })]);
      expect(editor()).toBeNull();
      expect(node('name', 0)).toBeNull();
    });

    it('does not add anything when no node is being edited', () => {
      virtual.range = [25, 29];
      renderTree({ rows: docs, edit: makeGridEdit(), initial: ['L0|[]'] });
      expect(node('name', 0)).toBeNull();
      expect(root(25)).not.toBeNull();
    });

    it('does not pin an editing node that disappeared', () => {
      const edit = makeGridEdit();
      virtual.range = [0, 3];
      const { rerender } = renderTree({ rows: docs, edit, initial: ['L0|[]'] });
      fireEvent.doubleClick(valueOf(node('name', 0)));
      expect(editor()).not.toBeNull();
      virtual.range = [0, 3];
      rerender(<Harness rows={[]} edit={edit} />);
      expect(screen.queryByRole('treeitem')).toBeNull();
    });
  });

  describe('onEndReached', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => [raw({ n: i })]);

    it('asks once when the last shown document is within 10 of the end and again after a page loads', () => {
      const onEndReached = vi.fn();
      const rows = many(30);
      const { rerender } = renderTree({ rows, hasMore: true, onEndReached });
      expect(onEndReached).toHaveBeenCalledTimes(1);
      rerender(<Harness rows={[...rows]} hasMore loading onEndReached={onEndReached} />);
      rerender(<Harness rows={[...rows]} hasMore onEndReached={onEndReached} />);
      expect(onEndReached).toHaveBeenCalledTimes(1);
      rerender(<Harness rows={many(60)} hasMore onEndReached={onEndReached} />);
      expect(onEndReached).toHaveBeenCalledTimes(2);
    });

    it('does not ask while the last shown document is far from the end', () => {
      virtual.visible = 5;
      const onEndReached = vi.fn();
      renderTree({ rows: many(100), hasMore: true, onEndReached });
      expect(onEndReached).not.toHaveBeenCalled();
    });

    it.each([
      ['hasMore is off', { hasMore: false }],
      ['a page is loading', { hasMore: true, loading: true }],
    ])('does not ask when %s', (_n, extra) => {
      const onEndReached = vi.fn();
      renderTree({ rows: many(3), onEndReached, ...extra });
      expect(onEndReached).not.toHaveBeenCalled();
    });

    it('does not fail without a handler', () => {
      renderTree({ rows: many(3), hasMore: true });
      expect(screen.getAllByRole('treeitem')).toHaveLength(3);
    });

    it('counts new documents out of the loaded rows when deciding to ask', () => {
      const onEndReached = vi.fn();
      renderTree({ rows: many(3), hasMore: true, onEndReached, edit: makeGridEdit({ newRows: [[null], [null]] }) });
      expect(onEndReached).toHaveBeenCalledTimes(1);
    });
  });
});
