import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useCallback, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MONGO_DATE_TARGET } from '@/common/utils/dateTimeValue';
import type { GridEdit, GridPicker } from '@/components/display/dataGrid/useGridEdit';
import MongoGrid from '@/components/display/mongoView/MongoGrid';
import type { MongoEditError } from '@/components/display/mongoView/mongoValue';
import { useMongoDocs } from '@/components/display/mongoView/useMongoDocs';
import { showDateTimePickerModal } from '@/components/modals/lazyModals';
import { fillOf } from '@/test/_helpers/buttonFill';
import { COPY, makeGridEdit, pick } from '@/test/_helpers/dataGrid';
import { expansionOf } from '@/test/_helpers/mongoExpansion';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

type Options = {
  count: number;
  getScrollElement: () => unknown;
  getItemKey?: (index: number) => unknown;
  horizontal?: boolean;
  paddingStart?: number;
  estimateSize: (index?: number) => number;
  rangeExtractor?: (range: { startIndex: number; endIndex: number; overscan: number; count: number }) => number[];
};

// jsdom không có layout nên virtualizer render mọi mục trừ khi đặt phạm vi hiển thị.
const virtual = vi.hoisted(() => ({
  scrollToIndex: vi.fn(),
  measure: vi.fn(),
  rowWindow: null as [number, number] | null,
  columnWindow: null as [number, number] | null,
  /** Số chỉ số cột thừa vượt quá `count` (virtualizer giữ mục cũ sau khi số cột giảm). */
  staleColumns: 0,
}));

vi.mock('@tanstack/react-virtual', async () => {
  const actual = await vi.importActual<typeof import('@tanstack/react-virtual')>('@tanstack/react-virtual');
  const { useRef } = await import('react');
  return {
    defaultRangeExtractor: actual.defaultRangeExtractor,
    useVirtualizer: (options: Options) => {
      const sizes = Array.from({ length: options.count }, (_, i) => options.estimateSize(i));
      const pad = options.paddingStart ?? 0;
      const win = options.horizontal ? virtual.columnWindow : virtual.rowWindow;
      const indexes =
        win && options.rangeExtractor
          ? options.rangeExtractor({ startIndex: win[0], endIndex: win[1], overscan: 0, count: options.count })
          : sizes.map((_, i) => i);
      options.getScrollElement();
      const stale = options.horizontal ? virtual.staleColumns : 0;
      for (let i = options.count; i < options.count + stale; i++) indexes.push(i);
      const items = indexes.map(index => ({
        key: options.getItemKey?.(index) ?? index,
        index,
        size: options.estimateSize(index),
        start: pad + sizes.slice(0, index).reduce((a, b) => a + b, 0),
      }));
      // Như virtualizer thật: một instance ổn định qua các lần render.
      const instance = useRef({
        measure: virtual.measure,
        scrollToIndex: virtual.scrollToIndex,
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
      instance.current.total = pad + sizes.reduce((a, b) => a + b, 0);
      return instance.current;
    },
  };
});

vi.mock('@/components/modals/lazyModals', () => ({ showDateTimePickerModal: vi.fn() }));

const oid = (n: number) => ({ $oid: `${'507f1f77bcf86cd79943901'}${n}` });
const int = (n: number) => ({ $numberInt: String(n) });
const raw = (o: unknown) => JSON.stringify(o);

const D0 = { _id: oid(0), name: 'Ann', qty: int(5), meta: { city: 'X', tags: ['a'] }, note: null };
const D1 = { _id: oid(1), name: 'Bob', qty: int(6), meta: { city: 'Y' } };
const ROWS = [[raw(D0)], [raw(D1)]];
// Cột khi `meta` mở: 0 _id, 1 name, 2 qty, 3 meta, 4 meta.city, 5 meta.tags, 6 note.

const LABELS = {
  documentSummary: (n: number) => `Doc ${n}`,
  arraySummary: (n: number) => `Arr ${n}`,
  expand: 'Expand',
  collapse: 'Collapse',
  deleteField: 'Delete field',
};

type HarnessProps = {
  rows?: (string | null)[][];
  edit?: GridEdit;
  initial?: string[];
  /** Trạng thái sau Expand All; `initial` khi đó là các cột ngoại lệ. */
  all?: boolean;
  hasMore?: boolean;
  loading?: boolean;
  onEndReached?: () => void;
  onEditError?: (e: MongoEditError) => void;
  onToggle?: (id: string) => void;
};

function Harness({
  rows = ROWS,
  edit,
  initial = [],
  all = false,
  onToggle,
  onEditError = () => {},
  ...rest
}: HarnessProps) {
  // Như `TableDataView`: mỗi document đổi đi vào `onSetCell` của cột 0.
  const onSetDocs = useCallback(
    (values: ReadonlyMap<number, string | null>) => {
      for (const [row, value] of values) edit?.onSetCell(row, 0, value);
    },
    [edit]
  );
  const docs = useMongoDocs({ rows, edit, onSetDocs });
  const [expanded, setExpanded] = useState(() => expansionOf(initial, all));
  const toggle = useCallback(
    (id: string) => {
      onToggle?.(id);
      setExpanded(prev => {
        const next = new Set(prev.ids);
        if (!next.delete(id)) next.add(id);
        return expansionOf(next, prev.all);
      });
    },
    [onToggle]
  );
  return (
    <MongoGrid
      docs={docs}
      nullText="NULL"
      copyLabels={COPY}
      labels={LABELS}
      expanded={expanded as never}
      onToggleColumn={toggle}
      edit={edit}
      onEditError={onEditError}
      {...rest}
    />
  );
}

const META = '["meta"]';
const renderGrid = (props: HarnessProps = {}) => renderWithProviders(<Harness {...props} />);
const root = () => document.querySelector<HTMLElement>('[data-mongo-view="grid"]') as HTMLElement;
const cellAt = (row: number, col: number) =>
  document.querySelector<HTMLElement>(`[data-row="${row}"] [data-col="${col}"]`) as HTMLElement;
const rowEl = (row: number) => document.querySelector<HTMLElement>(`[data-row="${row}"]`) as HTMLElement;
const headerAt = (col: number) => document.querySelector<HTMLElement>(`[data-hcol="${col}"]`) as HTMLElement;
const headers = () => [...document.querySelectorAll('[data-hcol]')].map(h => h.getAttribute('data-path'));
const editor = () => document.querySelector<HTMLInputElement>('input');
const key = (k: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(root(), { key: k, ...init });
const lastSet = (edit: GridEdit) => (edit.onSetCell as ReturnType<typeof vi.fn>).mock.calls.at(-1);

describe('MongoGrid', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    virtual.rowWindow = null;
    virtual.columnWindow = null;
    virtual.staleColumns = 0;
  });

  describe('columns and cells', () => {
    it('shows one column per top level key with _id first and a numbered row index', () => {
      renderGrid();
      expect(headers()).toEqual(['_id', 'name', 'qty', 'meta', 'note']);
      expect(cellAt(0, -1)).toHaveTextContent('1');
      expect(cellAt(1, -1)).toHaveTextContent('2');
      expect(cellAt(0, 1)).toHaveTextContent('Ann');
      expect(cellAt(0, 2)).toHaveTextContent('5');
      expect(cellAt(0, 0)).toHaveTextContent(String(oid(0).$oid));
    });

    it('shows NULL for a Null value, nothing for a missing field and the summary of a Document', () => {
      renderGrid();
      expect(cellAt(0, 4)).toHaveTextContent('NULL');
      expect(cellAt(0, 4).className).toContain('null');
      expect(cellAt(1, 4)).toHaveTextContent('');
      expect(cellAt(1, 4).className).not.toContain('null');
      expect(cellAt(0, 3)).toHaveTextContent('Doc 2');
      expect(cellAt(0, 3).className).toContain('summary');
    });

    it('clips long texts in the cell and in its tooltip', () => {
      const long = 'x'.repeat(1500);
      renderGrid({ rows: [[raw({ s: long })]] });
      expect(cellAt(0, 0).textContent).toHaveLength(200);
      expect(cellAt(0, 0).getAttribute('title')).toHaveLength(1000);
      cleanupLong();
      renderGrid({ rows: [[raw({ s: 'short' })]] });
      expect(cellAt(0, 0)).toHaveAttribute('title', 'short');
    });

    it('skips virtual columns past the end of the column list', () => {
      virtual.staleColumns = 2;
      renderGrid();
      expect(headers()).toEqual(['_id', 'name', 'qty', 'meta', 'note']);
      expect(cellAt(0, 5)).toBeNull();
    });

    it('has a column of an empty collection with no rows', () => {
      renderGrid({ rows: [] });
      expect(headers()).toEqual([]);
      expect(document.querySelector('[data-row]')).toBeNull();
    });
  });

  describe('expanding Document and Array columns', () => {
    it('SP-22 F8 (guard): the column and cell arrows keep no background', () => {
      renderGrid();

      expect(headerAt(3).querySelector('button')).toHaveAttribute('data-variant', 'subtle');
      expect(cellAt(0, 3).querySelector('[data-cell-toggle]')).toHaveAttribute('data-variant', 'subtle');
    });

    it('expands a Document column into its keys right after it and collapses it again', () => {
      const onToggle = vi.fn();
      renderGrid({ onToggle });
      const open = headerAt(3).querySelector('button') as HTMLElement;
      expect(open).toHaveAttribute('aria-label', 'Expand');
      fireEvent.click(open);
      expect(onToggle).toHaveBeenCalledWith(META);
      expect(headers()).toEqual(['_id', 'name', 'qty', 'meta', 'meta.city', 'meta.tags', 'note']);
      expect(cellAt(0, 4)).toHaveTextContent('X');
      expect(cellAt(0, 5)).toHaveTextContent('Arr 1');
      expect(cellAt(1, 5)).toHaveTextContent('');
      expect(headerAt(3).querySelector('button')).toHaveAttribute('aria-label', 'Collapse');
      fireEvent.click(headerAt(3).querySelector('button') as HTMLElement);
      expect(headers()).toEqual(['_id', 'name', 'qty', 'meta', 'note']);
    });

    it('expands from the toggle in a cell without selecting or editing it', () => {
      const onToggle = vi.fn();
      renderGrid({ onToggle, edit: makeGridEdit() });
      const toggle = cellAt(0, 3).querySelector('[data-cell-toggle]') as HTMLElement;
      expect(toggle).toHaveAttribute('aria-label', 'Expand');
      expect(fireEvent.mouseDown(toggle)).toBe(false);
      fireEvent.doubleClick(toggle);
      expect(editor()).toBeNull();
      fireEvent.click(toggle);
      expect(onToggle).toHaveBeenCalledWith(META);
      expect(cellAt(0, 3).querySelector('[data-cell-toggle]')).toHaveAttribute('aria-label', 'Collapse');
    });

    it('does not show a toggle for a cell whose value is not a Document or Array', () => {
      renderGrid({ rows: [[raw({ a: { x: 1 } })], [raw({ a: 'plain' })]], initial: ['["a"]'] });
      expect(cellAt(0, 0).querySelector('[data-cell-toggle]')).not.toBeNull();
      expect(cellAt(1, 0).querySelector('[data-cell-toggle]')).toBeNull();
      expect(cellAt(1, 0)).toHaveTextContent('plain');
      expect(cellAt(1, 1)).toHaveTextContent('');
    });

    it('marks the toggle of a selected row as active', () => {
      renderGrid();
      pick(cellAt(0, -1));
      expect(cellAt(0, 3).querySelector('[data-cell-toggle]')).toHaveAttribute('data-active', 'true');
      expect(cellAt(1, 3).querySelector('[data-cell-toggle]')).not.toHaveAttribute('data-active');
    });

    it('keeps the selection when a document change leaves the column set alone, clears it when columns change', () => {
      const { rerender } = renderGrid();
      pick(cellAt(0, 1));
      expect(cellAt(0, 1).className).toContain('focused');
      rerender(<Harness rows={[[raw({ ...D0, name: 'Zed' })], ROWS[1]]} />);
      expect(cellAt(0, 1).className).toContain('focused');
      rerender(<Harness rows={[[raw({ ...D0, extra: 1 })], ROWS[1]]} />);
      expect(cellAt(0, 1).className).not.toContain('focused');
    });
  });

  describe('column resize', () => {
    let frames: FrameRequestCallback[];
    let captured: boolean;
    const resizer = (col: number) => headerAt(col).querySelector('[data-resizer]') as HTMLElement;
    const flush = () =>
      act(() => {
        const pending = frames;
        frames = [];
        for (const cb of pending) cb(0);
      });

    beforeEach(() => {
      frames = [];
      captured = true;
      vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
      vi.stubGlobal('cancelAnimationFrame', (id: number) => {
        if (id > 0) frames[id - 1] = () => {};
      });
      HTMLElement.prototype.setPointerCapture = vi.fn();
      HTMLElement.prototype.hasPointerCapture = vi.fn(() => captured);
    });

    afterEach(() => vi.unstubAllGlobals());

    it('widens a column by the drag distance and never below 48px', () => {
      renderGrid();
      fireEvent.pointerDown(resizer(1), { clientX: 100, pointerId: 3 });
      expect(HTMLElement.prototype.setPointerCapture).toHaveBeenCalledWith(3);
      fireEvent.pointerMove(resizer(1), { clientX: 140, pointerId: 3 });
      flush();
      expect(headerAt(1)).toHaveStyle({ width: '200px' });
      expect(headerAt(0)).toHaveStyle({ width: '160px' });
      expect(virtual.measure).toHaveBeenCalled();
      fireEvent.pointerDown(resizer(1), { clientX: 500, pointerId: 3 });
      fireEvent.pointerMove(resizer(1), { clientX: 0, pointerId: 3 });
      flush();
      expect(headerAt(1)).toHaveStyle({ width: '48px' });
    });

    it('keeps the width when a move changes nothing, ignores moves without capture and other buttons', () => {
      renderGrid();
      fireEvent.pointerDown(resizer(1), { clientX: 0, pointerId: 1 });
      fireEvent.pointerMove(resizer(1), { clientX: 0, pointerId: 1 });
      flush();
      expect(headerAt(1)).toHaveStyle({ width: '160px' });
      captured = false;
      fireEvent.pointerMove(resizer(1), { clientX: 50, pointerId: 1 });
      expect(frames).toHaveLength(0);
      vi.mocked(HTMLElement.prototype.setPointerCapture).mockClear();
      fireEvent.pointerDown(resizer(1), { clientX: 0, pointerId: 1, button: 2 });
      expect(HTMLElement.prototype.setPointerCapture).not.toHaveBeenCalled();
    });

    it('updates once per frame: only the last move counts', () => {
      renderGrid();
      fireEvent.pointerDown(resizer(2), { clientX: 0, pointerId: 1 });
      fireEvent.pointerMove(resizer(2), { clientX: 10, pointerId: 1 });
      fireEvent.pointerMove(resizer(2), { clientX: 30, pointerId: 1 });
      flush();
      expect(headerAt(2)).toHaveStyle({ width: '190px' });
    });
  });

  describe('selection and copy', () => {
    it('selects a cell and a header column and tints the row range', () => {
      renderGrid();
      pick(cellAt(0, 1));
      expect(cellAt(0, 1).className).toContain('focused');
      pick(headerAt(1));
      expect(headerAt(1).className).toContain('selected');
      expect(cellAt(1, 1).className).toContain('selected');
      expect(cellAt(1, 2).className).not.toContain('selected');
      pick(cellAt(0, -1));
      expect(rowEl(0).className).toContain('selected');
      expect(rowEl(1).className).not.toContain('selected');
    });

    it('tints the cells of a dragged range', () => {
      renderGrid();
      fireEvent.mouseDown(cellAt(0, 1));
      fireEvent.mouseUp(cellAt(0, 1));
      fireEvent.mouseDown(cellAt(1, 2), { shiftKey: true });
      fireEvent.mouseUp(cellAt(1, 2), { shiftKey: true });
      expect(cellAt(0, 1).className).toContain('selected');
      expect(cellAt(1, 2).className).toContain('selected');
      expect(cellAt(0, 0).className).not.toContain('selected');
      expect(cellAt(1, 3).className).not.toContain('selected');
    });

    it('offers Copy items only, without edit', async () => {
      renderGrid();
      fireEvent.contextMenu(cellAt(0, 1), { clientX: 5, clientY: 5 });
      expect(await screen.findByText('Copy', undefined, { timeout: 2000 })).toBeInTheDocument();
      expect(screen.getByText('Copy with headers')).toBeInTheDocument();
      expect(screen.queryByText('Set NULL')).not.toBeInTheDocument();
      expect(screen.queryByText('Delete field')).not.toBeInTheDocument();
    });

    it('closes the context menu when the grid scrolls', async () => {
      renderGrid();
      fireEvent.scroll(root());
      fireEvent.contextMenu(cellAt(0, 1), { clientX: 5, clientY: 5 });
      await screen.findByText('Copy', undefined, { timeout: 2000 });
      fireEvent.scroll(root());
      await waitFor(() => expect(screen.queryByText('Copy')).not.toBeInTheDocument());
    });

    it('moves the selection with the arrow keys before any editing key is considered', () => {
      renderGrid({ edit: makeGridEdit() });
      key('ArrowDown');
      expect(cellAt(0, 0).className).toContain('focused');
      key('ArrowRight');
      expect(cellAt(0, 1).className).toContain('focused');
      expect(editor()).toBeNull();
    });

    it('keeps the grid without a double click handler when it is view only', () => {
      renderGrid();
      fireEvent.doubleClick(cellAt(0, 1));
      key('F2');
      expect(editor()).toBeNull();
    });
  });

  describe('row states', () => {
    it('marks new, edited and deleted rows and only the changed cell of an edited row', () => {
      const edit = makeGridEdit({
        newRows: [[raw({ name: 'Nia' })]],
        edited: new Map([[0, new Map([[0, raw({ ...D0, name: 'Zed' })]])]]),
        deleted: new Set([1]),
      });
      renderGrid({ edit });
      expect(rowEl(0)).toHaveAttribute('data-state', 'new');
      expect(rowEl(1)).toHaveAttribute('data-state', 'edited');
      expect(rowEl(2)).toHaveAttribute('data-state', 'deleted');
      expect(cellAt(0, -1)).toHaveAttribute('title', 'New row');
      expect(cellAt(1, -1)).toHaveAttribute('title', 'Edited row');
      expect(cellAt(2, -1)).toHaveAttribute('title', 'Row to delete');
      expect(cellAt(1, 1)).toHaveTextContent('Zed');
      expect(cellAt(1, 1)).toHaveAttribute('data-edited', 'true');
      expect(cellAt(1, 2)).not.toHaveAttribute('data-edited');
    });

    it('shows no state on an untouched row', () => {
      renderGrid({ edit: makeGridEdit() });
      expect(rowEl(0)).not.toHaveAttribute('data-state');
      expect(cellAt(0, -1)).not.toHaveAttribute('title');
    });

    it('shows a new document key that the loaded rows lack as a column', () => {
      renderGrid({ edit: makeGridEdit({ newRows: [[raw({ fresh: 'f' })]] }) });
      expect(headers()).toContain('fresh');
    });
  });

  describe('editing', () => {
    it('double click opens the editor on an editable cell and Enter saves the whole document', () => {
      const edit = makeGridEdit();
      renderGrid({ edit });
      fireEvent.doubleClick(cellAt(0, 1));
      expect(editor()).toHaveValue('Ann');
      fireEvent.change(editor() as HTMLInputElement, { target: { value: 'Zed' } });
      fireEvent.keyDown(editor() as HTMLInputElement, { key: 'Enter' });
      expect(edit.onSetCell).toHaveBeenCalledTimes(1);
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, name: 'Zed' })]);
    });

    it('does not open the editor on _id, Document cells, a header or the row index', () => {
      renderGrid({ edit: makeGridEdit() });
      fireEvent.doubleClick(cellAt(0, 0));
      fireEvent.doubleClick(cellAt(0, 3));
      fireEvent.doubleClick(cellAt(0, -1));
      fireEvent.doubleClick(headerAt(1));
      expect(editor()).toBeNull();
    });

    it('opens the editor with F2 or a typed character on an editable cell only', () => {
      renderGrid({ edit: makeGridEdit() });
      key('F2');
      expect(editor()).toBeNull();
      pick(cellAt(0, 0));
      key('F2');
      key('x');
      key('Process');
      expect(editor()).toBeNull();
      pick(cellAt(0, 1));
      key('F2');
      expect(editor()).toHaveValue('Ann');
    });

    it('keys that do not open the editor reach the grid handler even on a locked cell', () => {
      const edit = makeGridEdit();
      renderGrid({ edit });
      pick(cellAt(0, 0));
      key('x', { ctrlKey: true });
      key('Escape');
      expect(editor()).toBeNull();
      expect(edit.onSetCell).not.toHaveBeenCalled();
    });

    it('reports an invalid value through onEditError and saves nothing', () => {
      const edit = makeGridEdit();
      const onEditError = vi.fn();
      renderGrid({ edit, onEditError });
      fireEvent.doubleClick(cellAt(0, 2));
      fireEvent.change(editor() as HTMLInputElement, { target: { value: 'abc' } });
      fireEvent.keyDown(editor() as HTMLInputElement, { key: 'Enter' });
      expect(onEditError).toHaveBeenCalledWith({ kind: 'value', value: 'abc', type: 'Int32' });
      expect(edit.onSetCell).not.toHaveBeenCalled();
    });

    it('edits an Int32 into the canonical tag', () => {
      const edit = makeGridEdit();
      renderGrid({ edit });
      fireEvent.doubleClick(cellAt(1, 2));
      fireEvent.change(editor() as HTMLInputElement, { target: { value: '9' } });
      fireEvent.keyDown(editor() as HTMLInputElement, { key: 'Enter' });
      expect(lastSet(edit)).toEqual([1, 0, raw({ ...D1, qty: int(9) })]);
    });

    it('edits an expanded child cell by its path', () => {
      const edit = makeGridEdit();
      renderGrid({ edit, initial: [META] });
      fireEvent.doubleClick(cellAt(0, 4));
      fireEvent.change(editor() as HTMLInputElement, { target: { value: 'Z' } });
      fireEvent.keyDown(editor() as HTMLInputElement, { key: 'Enter' });
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, meta: { ...D0.meta, city: 'Z' } })]);
    });

    it('fills a missing field of a document whose column is a String', () => {
      const edit = makeGridEdit();
      renderGrid({ edit, initial: [META] });
      fireEvent.doubleClick(cellAt(1, 4 + 2));
      fireEvent.change(editor() as HTMLInputElement, { target: { value: 'n' } });
      fireEvent.keyDown(editor() as HTMLInputElement, { key: 'Enter' });
      expect(lastSet(edit)).toEqual([1, 0, raw({ ...D1, note: 'n' })]);
    });

    it('keeps the edited cell mounted when it scrolls out of the visible window', () => {
      const edit = makeGridEdit();
      virtual.rowWindow = [0, 0];
      virtual.columnWindow = [0, 1];
      renderGrid({ edit });
      expect(rowEl(1)).toBeNull();
      fireEvent.doubleClick(cellAt(0, 1));
      expect(editor()).not.toBeNull();
      // Cột 4 nằm ngoài cửa sổ nên chưa có ô.
      expect(cellAt(0, 4)).toBeNull();
    });

    it('pins the edited row and column outside the window, and ignores a pin past the end', () => {
      const edit = makeGridEdit();
      virtual.rowWindow = [0, 0];
      virtual.columnWindow = [0, 1];
      const { rerender } = renderGrid({ edit });
      fireEvent.doubleClick(cellAt(0, 1));
      virtual.rowWindow = [1, 1];
      virtual.columnWindow = [3, 4];
      rerender(<Harness edit={edit} />);
      // Hàng 0 và cột 1 đang sửa vẫn được render dù cửa sổ đã chuyển đi.
      expect(editor()).not.toBeNull();
      expect(rowEl(0)).not.toBeNull();
      expect(rowEl(1)).not.toBeNull();
      expect(headerAt(1)).not.toBeNull();
      expect(headerAt(3)).not.toBeNull();
      expect(headerAt(2)).toBeNull();
    });

    it('does not pin an editing row that no longer exists', () => {
      const edit = makeGridEdit();
      const { rerender } = renderGrid({ edit });
      fireEvent.doubleClick(cellAt(1, 1));
      expect(editor()).not.toBeNull();
      virtual.rowWindow = [0, 0];
      rerender(<Harness edit={edit} rows={[ROWS[0]]} />);
      expect(rowEl(0)).not.toBeNull();
      expect(rowEl(1)).toBeNull();
    });

    it('Delete and Ctrl+0 on a selection go through onSetCells to the document', () => {
      const edit = makeGridEdit();
      renderGrid({ edit });
      pick(cellAt(0, 1));
      key('0', { ctrlKey: true });
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, name: null })]);
    });

    it('ignores Delete on a non-String cell without reporting an error', () => {
      const edit = makeGridEdit();
      const onEditError = vi.fn();
      renderGrid({ edit, onEditError });
      // Cột qty (Int32) với Delete (chuỗi rỗng) bị bỏ qua nên không báo lỗi.
      pick(cellAt(0, 2));
      key('Delete');
      expect(onEditError).not.toHaveBeenCalled();
      expect(edit.onSetCell).not.toHaveBeenCalled();
    });

    describe('toggling a column while a cell is being edited (B4)', () => {
      const typeInName = () => {
        fireEvent.doubleClick(cellAt(0, 1));
        fireEvent.change(editor() as HTMLInputElement, { target: { value: 'Zed' } });
      };

      it('saves the typed value to its own field when the header button expands a column', () => {
        const edit = makeGridEdit();
        const onToggle = vi.fn();
        renderGrid({ edit, onToggle });
        typeInName();
        fireEvent.click(headerAt(3).querySelector('button') as HTMLElement);
        expect(edit.onSetCell).toHaveBeenCalledTimes(1);
        expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, name: 'Zed' })]);
        expect(onToggle).toHaveBeenCalledWith(META);
        expect(editor()).toBeNull();
        expect(headers()).toContain('meta.city');
      });

      it('saves the typed value to its own field when the toggle in a cell expands a column', () => {
        const edit = makeGridEdit();
        renderGrid({ edit });
        typeInName();
        fireEvent.click(cellAt(1, 3).querySelector('[data-cell-toggle]') as HTMLElement);
        expect(edit.onSetCell).toHaveBeenCalledTimes(1);
        expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, name: 'Zed' })]);
        expect(headers()).toContain('meta.city');
      });

      it('moves the focus to the grid before toggling', () => {
        renderGrid({ edit: makeGridEdit() });
        typeInName();
        expect(document.activeElement).toBe(editor());
        fireEvent.click(headerAt(3).querySelector('button') as HTMLElement);
        expect(document.activeElement).toBe(root());
      });
    });
  });

  describe('date/time picker button (R11)', () => {
    const pickerMock = vi.mocked(showDateTimePickerModal);
    const ms = Date.UTC(2024, 0, 2, 3, 4, 5, 678);
    const date = (value: number) => ({ $date: { $numberLong: String(value) } });
    const DD = { _id: oid(0), name: 'Ann', qty: int(5), at: date(ms) };
    const DATE_ROWS = [[raw(DD)]];
    // Cột: 0 _id, 1 name, 2 qty, 3 at.
    const picker = (): GridPicker => ({ label: 'Choose date or time', canPick: vi.fn(() => false), onPick: vi.fn() });
    const pickBtn = () => document.querySelector<HTMLElement>('[data-pick-value]');
    const render = (extra: HarnessProps = {}) => {
      const edit = makeGridEdit({ picker: picker() });
      const onEditError = vi.fn();
      renderGrid({ rows: DATE_ROWS, edit, onEditError, ...extra });
      return { edit, onEditError };
    };
    it('SP-22 F8: fills the value picker button gray', () => {
      render();

      fireEvent.doubleClick(cellAt(0, 3));

      expect(fillOf(pickBtn() as HTMLElement)).toBe('gray');
    });

    it('shows the button on a Date cell being edited only, not on String or Int cells (RG-F23-05)', () => {
      render();
      fireEvent.doubleClick(cellAt(0, 3));
      expect(editor()).toHaveValue('2024-01-02T03:04:05.678Z');
      expect(pickBtn()).not.toBeNull();
      expect(cellAt(0, 3).className).toMatch(/cellPick/);
      fireEvent.keyDown(editor() as HTMLInputElement, { key: 'Escape' });
      for (const col of [1, 2]) {
        fireEvent.doubleClick(cellAt(0, col));
        expect(editor()).not.toBeNull();
        expect(pickBtn()).toBeNull();
        fireEvent.keyDown(editor() as HTMLInputElement, { key: 'Escape' });
      }
    });

    it('shows no button when the edit has no picker, or the grid is not editable', () => {
      renderGrid({ rows: DATE_ROWS, edit: makeGridEdit() });
      fireEvent.doubleClick(cellAt(0, 3));
      expect(editor()).not.toBeNull();
      expect(pickBtn()).toBeNull();
    });

    it('opens no editor and no button on a Date cell when the grid has no edit, as in SQL results (RG-F23-08)', () => {
      renderGrid({ rows: DATE_ROWS });
      fireEvent.doubleClick(cellAt(0, 3));
      expect(editor()).toBeNull();
      expect(pickBtn()).toBeNull();
    });

    it('shows a button on a Date cell that holds a value outside the ISO range (Q62=B)', () => {
      render({ rows: [[raw({ ...DD, at: date(Date.UTC(10000, 0, 1)) })]] });
      fireEvent.doubleClick(cellAt(0, 3));
      expect(pickBtn()).not.toBeNull();
    });

    it('opens the dialog with the millisecond digits for a Date outside the ISO range (Q62=B)', async () => {
      const far = Date.UTC(10000, 0, 1);
      pickerMock.mockResolvedValue(null);
      render({ rows: [[raw({ ...DD, at: date(far) })]] });
      fireEvent.doubleClick(cellAt(0, 3));
      const text = (editor() as HTMLInputElement).value;
      expect(text).toBe(String(far));
      fireEvent.click(pickBtn() as HTMLElement);
      expect(pickerMock).toHaveBeenCalledExactlyOnceWith({ target: MONGO_DATE_TARGET, text });
      await act(async () => {});
    });

    it('shows the button on a Null cell of a Date column; the dialog gets empty text and OK writes $date (Q62=B)', async () => {
      pickerMock.mockResolvedValue('2024-01-09T03:04:05.000Z');
      const { edit } = render({ rows: [[raw(DD)], [raw({ ...DD, _id: oid(1), at: null })]] });
      fireEvent.doubleClick(cellAt(1, 3));
      expect(editor()).toHaveValue('');
      expect(pickBtn()).not.toBeNull();
      fireEvent.click(pickBtn() as HTMLElement);

      expect(pickerMock).toHaveBeenCalledExactlyOnceWith({ target: MONGO_DATE_TARGET, text: '' });
      await waitFor(() => expect(edit.onSetCell).toHaveBeenCalledTimes(1));
      expect(lastSet(edit)).toEqual([1, 0, raw({ ...DD, _id: oid(1), at: date(Date.UTC(2024, 0, 9, 3, 4, 5)) })]);
    });

    it('mouse down on the button keeps the editor open', () => {
      render();
      fireEvent.doubleClick(cellAt(0, 3));
      const input = editor() as HTMLInputElement;
      expect(fireEvent.mouseDown(pickBtn() as HTMLElement)).toBe(false);
      expect(input).toHaveFocus();
      expect(editor()).toBe(input);
    });

    it('click opens the dialog with the typed text and writes the chosen date as $date', async () => {
      pickerMock.mockResolvedValue('2024-01-09T03:04:05.678Z');
      const { edit } = render();
      fireEvent.doubleClick(cellAt(0, 3));
      fireEvent.click(pickBtn() as HTMLElement);

      expect(pickerMock).toHaveBeenCalledExactlyOnceWith({
        target: MONGO_DATE_TARGET,
        text: '2024-01-02T03:04:05.678Z',
      });
      expect(editor()).toBeNull();
      await waitFor(() => expect(edit.onSetCell).toHaveBeenCalledTimes(1));
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...DD, at: date(Date.UTC(2024, 0, 9, 3, 4, 5, 678)) })]);
    });

    it.each([
      ['cancelled', null],
      ['chunk failed to load', undefined],
    ])('writes nothing when the dialog is %s', async (_n, value) => {
      pickerMock.mockResolvedValue(value as never);
      const { edit, onEditError } = render();
      fireEvent.doubleClick(cellAt(0, 3));
      fireEvent.click(pickBtn() as HTMLElement);
      await waitFor(() => expect(pickerMock).toHaveBeenCalled());
      await act(async () => {});
      expect(edit.onSetCell).not.toHaveBeenCalled();
      expect(onEditError).not.toHaveBeenCalled();
    });

    it('reports onEditError (kind value) when the chosen text is not a date', async () => {
      pickerMock.mockResolvedValue('not-a-date');
      const { edit, onEditError } = render();
      fireEvent.doubleClick(cellAt(0, 3));
      fireEvent.click(pickBtn() as HTMLElement);
      await waitFor(() =>
        expect(onEditError).toHaveBeenCalledWith({ kind: 'value', value: 'not-a-date', type: 'Date' })
      );
      expect(edit.onSetCell).not.toHaveBeenCalled();
    });

    it('typing an ISO date by hand still writes $date (RG-F23-05)', () => {
      const { edit } = render();
      fireEvent.doubleClick(cellAt(0, 3));
      fireEvent.change(editor() as HTMLInputElement, { target: { value: '2025-05-06T07:08:09.000Z' } });
      fireEvent.keyDown(editor() as HTMLInputElement, { key: 'Enter' });
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...DD, at: date(Date.UTC(2025, 4, 6, 7, 8, 9)) })]);
      expect(pickerMock).not.toHaveBeenCalled();
    });

    it('hides the button when the edited column disappears from under the editor', () => {
      const edit = makeGridEdit({ picker: picker() });
      const { rerender } = renderGrid({ rows: DATE_ROWS, edit });
      fireEvent.doubleClick(cellAt(0, 3));
      expect(pickBtn()).not.toBeNull();
      act(() => rerender(<Harness rows={[[raw({ _id: oid(0), name: 'Ann' })]]} edit={edit} />));
      expect(pickBtn()).toBeNull();
    });
  });

  describe('context menu with edit', () => {
    const open = async (target: HTMLElement) => {
      fireEvent.contextMenu(target, { clientX: 5, clientY: 5 });
      return screen.findByText('Set NULL', undefined, { timeout: 2000 });
    };

    it('Set NULL sets the cell under the pointer to Null', async () => {
      const edit = makeGridEdit();
      renderGrid({ edit });
      fireEvent.click(await open(cellAt(0, 1)));
      expect(lastSet(edit)).toEqual([0, 0, raw({ ...D0, name: null })]);
    });

    it('Delete field is enabled for a removable cell and removes it from the document', async () => {
      const edit = makeGridEdit();
      renderGrid({ edit });
      await open(cellAt(0, 1));
      const item = screen.getByText('Delete field').closest('button') as HTMLElement;
      expect(item).toBeEnabled();
      fireEvent.click(item);
      const { name: _name, ...rest } = D0;
      expect(lastSet(edit)).toEqual([0, 0, raw(rest)]);
    });

    it('Delete field is disabled for _id of a loaded row and does nothing', async () => {
      const edit = makeGridEdit();
      renderGrid({ edit });
      await open(cellAt(0, 0));
      const item = screen.getByText('Delete field').closest('button') as HTMLElement;
      expect(item).toBeDisabled();
      fireEvent.click(item);
      expect(edit.onSetCell).not.toHaveBeenCalled();
    });

    it('Delete row toggles the selected row, and Restore row replaces it for deleted rows', async () => {
      const edit = makeGridEdit();
      const { unmount } = renderGrid({ edit });
      await open(cellAt(1, 1));
      expect(screen.queryByText('Restore row')).not.toBeInTheDocument();
      fireEvent.click(screen.getByText('Delete row'));
      expect(edit.onToggleDeleteRows).toHaveBeenCalledWith([1]);
      unmount();

      const deleted = makeGridEdit({ deleted: new Set([1]) });
      renderGrid({ edit: deleted });
      await open(cellAt(1, 1));
      expect(screen.getByText('Restore row')).toBeInTheDocument();
      expect(screen.queryByText('Delete row')).not.toBeInTheDocument();
    });

    it('applies Delete field to every selected cell of the selection', async () => {
      const edit = makeGridEdit();
      renderGrid({ edit });
      pick(cellAt(0, 1));
      fireEvent.mouseDown(cellAt(1, 2), { shiftKey: true });
      fireEvent.mouseUp(cellAt(1, 2), { shiftKey: true });
      await open(cellAt(1, 2));
      fireEvent.click(screen.getByText('Delete field').closest('button') as HTMLElement);
      expect(edit.onSetCell).toHaveBeenCalledTimes(2);
    });
  });

  describe('empty collection (T4)', () => {
    it('shows a new row with no column and an empty value, and Add row works from nothing', () => {
      const edit = makeGridEdit({ newRows: [[null]] });
      renderGrid({ rows: [], edit });
      expect(headers()).toEqual([]);
      expect(rowEl(0)).toHaveAttribute('data-state', 'new');
      expect(cellAt(0, 0)).toBeNull();
    });

    it('selecting the index of the new row and pressing Copy keys does not fail without columns', () => {
      const edit = makeGridEdit({ newRows: [[null]] });
      renderGrid({ rows: [], edit });
      pick(cellAt(0, -1));
      expect(() => key('c', { ctrlKey: true })).not.toThrow();
      expect(headers()).toEqual([]);
    });

    it('ignores a cell edit for a column that does not exist', () => {
      const edit = makeGridEdit({ newRows: [[null]] });
      renderGrid({ rows: [], edit });
      key('F2');
      key('Delete');
      expect(editor()).toBeNull();
      expect(edit.onSetCell).not.toHaveBeenCalled();
    });
  });

  describe('onEndReached', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => [raw({ n: i })]);

    it('asks once for more when the last row is within 10 of the end and again after more rows load', () => {
      const onEndReached = vi.fn();
      const rows = many(30);
      const { rerender } = renderGrid({ rows, hasMore: true, onEndReached });
      expect(onEndReached).toHaveBeenCalledTimes(1);
      rerender(<Harness rows={[...rows]} hasMore loading onEndReached={onEndReached} />);
      rerender(<Harness rows={[...rows]} hasMore onEndReached={onEndReached} />);
      expect(onEndReached).toHaveBeenCalledTimes(1);
      rerender(<Harness rows={many(60)} hasMore onEndReached={onEndReached} />);
      expect(onEndReached).toHaveBeenCalledTimes(2);
    });

    it('does not ask while the last visible row is far from the end', () => {
      virtual.rowWindow = [0, 3];
      const onEndReached = vi.fn();
      renderGrid({ rows: many(100), hasMore: true, onEndReached });
      expect(onEndReached).not.toHaveBeenCalled();
    });

    it.each([
      ['hasMore is off', { hasMore: false }],
      ['a page is loading', { hasMore: true, loading: true }],
    ])('does not ask when %s', (_n, extra) => {
      const onEndReached = vi.fn();
      renderGrid({ rows: many(3), onEndReached, ...extra });
      expect(onEndReached).not.toHaveBeenCalled();
    });

    describe('while a cell is being edited', () => {
      const strings = (n: number) => Array.from({ length: n }, (_, i) => [raw({ n: `v${i}` })]);

      it('holds back onEndReached until the editor closes', () => {
        virtual.rowWindow = [0, 3];
        const onEndReached = vi.fn();
        const edit = makeGridEdit();
        const rows = strings(100);
        const { rerender } = renderGrid({ rows, edit, hasMore: true, onEndReached });
        fireEvent.doubleClick(cellAt(0, 0));
        expect(editor()).not.toBeNull();
        virtual.rowWindow = [95, 99];
        rerender(<Harness rows={rows} edit={edit} hasMore onEndReached={onEndReached} />);
        expect(onEndReached).not.toHaveBeenCalled();

        fireEvent.keyDown(editor() as HTMLInputElement, { key: 'Escape' });
        expect(editor()).toBeNull();
        expect(onEndReached).toHaveBeenCalledTimes(1);
      });
    });

    it('does not fail without a handler', () => {
      renderGrid({ rows: many(3), hasMore: true });
      expect(headers()).toEqual(['n']);
    });
  });
});

function cleanupLong() {
  document.body.innerHTML = '';
}

describe('MongoGrid F3: after Expand All', () => {
  const TAGS = '["meta","tags"]';

  it('opens the Document columns and leaves the Array columns closed', () => {
    renderGrid({ all: true });
    expect(headers()).toEqual(['_id', 'name', 'qty', 'meta', 'meta.city', 'meta.tags', 'note']);
  });

  it('closes a Document column that is an exception', () => {
    renderGrid({ all: true, initial: [META] });
    expect(headers()).toEqual(['_id', 'name', 'qty', 'meta', 'note']);
  });

  it('opens an Array column that was opened by hand', () => {
    renderGrid({ all: true, initial: [TAGS] });
    expect(headers()).toEqual(['_id', 'name', 'qty', 'meta', 'meta.city', 'meta.tags', 'meta.tags.0', 'note']);
  });
});

describe('MongoGrid F2: clicking the selected row number again', () => {
  it('clears the selection and reports no selected row', () => {
    const edit = makeGridEdit();
    renderGrid({ edit });
    pick(cellAt(1, -1));
    expect(edit.onSelectionChange).toHaveBeenLastCalledWith([1]);
    pick(cellAt(1, -1));
    expect(edit.onSelectionChange).toHaveBeenLastCalledWith([]);
  });
});
