import { act, renderHook } from '@testing-library/react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  type GridEdit,
  type GridPicker,
  isAllDeletedLoaded,
  keepEditorFocus,
  useGridEdit,
} from '@/components/display/dataGrid/useGridEdit';
import { makeGridEdit } from '@/test/_helpers/dataGrid';

describe('isAllDeletedLoaded', () => {
  it.each([
    { name: 'no rows', rows: [], newCount: 0, deleted: [0], expected: false },
    { name: 'one deleted loaded row', rows: [0], newCount: 0, deleted: [0], expected: true },
    { name: 'one loaded row not deleted', rows: [1], newCount: 0, deleted: [0], expected: false },
    { name: 'all rows deleted', rows: [0, 1, 2], newCount: 0, deleted: [0, 1, 2], expected: true },
    { name: 'one of the rows not deleted', rows: [0, 1, 2], newCount: 0, deleted: [0, 2], expected: false },
    { name: 'new row only', rows: [0], newCount: 1, deleted: [0], expected: false },
    { name: 'new row mixed with a deleted loaded row', rows: [0, 1], newCount: 1, deleted: [0], expected: false },
    { name: 'grid row is offset by the new rows', rows: [2, 3], newCount: 2, deleted: [0, 1], expected: true },
    {
      name: 'deleted index equal to the grid row does not count',
      rows: [2],
      newCount: 2,
      deleted: [2],
      expected: false,
    },
    { name: 'nothing deleted', rows: [0], newCount: 0, deleted: [], expected: false },
  ])('$name', ({ rows, newCount, deleted, expected }) => {
    expect(isAllDeletedLoaded(rows, newCount, new Set(deleted))).toBe(expected);
  });
});

describe('keepEditorFocus', () => {
  it('stops the mouse down from blurring the editor and from reaching the grid selection', () => {
    const e = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    keepEditorFocus(e as unknown as ReactMouseEvent);
    expect(e.preventDefault).toHaveBeenCalledTimes(1);
    expect(e.stopPropagation).toHaveBeenCalledTimes(1);
  });
});

describe('useGridEdit picker', () => {
  const scrollEl = { focus: vi.fn() };
  const setup = (edit: GridEdit | undefined) => {
    const selection = {
      selectedRows: [],
      setCursor: vi.fn(),
      moveTo: vi.fn(),
      clear: vi.fn(),
      getTarget: vi.fn(),
      sel: { cursor: { row: 1, col: 2 } },
    };
    return renderHook(() =>
      useGridEdit({
        edit,
        count: 3,
        columnCount: 3,
        getValue: () => 'abc',
        scrollRef: { current: scrollEl as unknown as HTMLDivElement },
        pinnedRef: { current: null },
        selection: selection as never,
      })
    );
  };
  const makePicker = (canPick = true): GridPicker => ({
    label: 'Pick',
    canPick: vi.fn(() => canPick),
    onPick: vi.fn(),
  });
  const f2 = (result: { current: ReturnType<typeof useGridEdit> }) => {
    const el = {};
    act(() =>
      result.current.onKeyDownGrid({ key: 'F2', target: el, currentTarget: el, preventDefault: vi.fn() } as never)
    );
  };

  it('is not pickable while no cell is being edited, and does not ask the picker', () => {
    const picker = makePicker();
    const { result } = setup(makeGridEdit({ picker }));
    expect(result.current.pickable).toBe(false);
    expect(picker.canPick).not.toHaveBeenCalled();
  });

  it('asks canPick with the edited cell only and follows its answer', () => {
    const picker = makePicker(true);
    const { result } = setup(makeGridEdit({ picker }));
    f2(result);
    expect(picker.canPick).toHaveBeenCalledWith(1, 2);
    expect(result.current.pickable).toBe(true);
  });

  it('is not pickable when canPick says no, or when the edit has no picker', () => {
    const no = setup(makeGridEdit({ picker: makePicker(false) }));
    f2(no.result);
    expect(no.result.current.editing).not.toBeNull();
    expect(no.result.current.pickable).toBe(false);

    const none = setup(makeGridEdit());
    f2(none.result);
    expect(none.result.current.editing).not.toBeNull();
    expect(none.result.current.pickable).toBe(false);
  });

  it('onClickPicker closes the editor without saving and passes the typed text to onPick', () => {
    const picker = makePicker();
    const edit = makeGridEdit({ picker });
    const { result } = setup(edit);
    f2(result);
    const input = document.createElement('input');
    input.value = 'typed';
    act(() => result.current.editorRef(input));

    act(() => result.current.onClickPicker());

    expect(picker.onPick).toHaveBeenCalledExactlyOnceWith(1, 2, 'typed');
    expect(edit.onSetCell).not.toHaveBeenCalled();
    expect(result.current.editing).toBeNull();
    expect(scrollEl.focus).toHaveBeenCalled();
  });

  it('onClickPicker falls back to the text the editor opened with when the input is gone', () => {
    const picker = makePicker();
    const { result } = setup(makeGridEdit({ picker }));
    f2(result);

    act(() => result.current.onClickPicker());

    expect(picker.onPick).toHaveBeenCalledExactlyOnceWith(1, 2, 'abc');
  });

  it('onClickPicker does nothing when no cell is being edited or there is no picker', () => {
    const picker = makePicker();
    const idle = setup(makeGridEdit({ picker }));
    act(() => idle.result.current.onClickPicker());
    expect(picker.onPick).not.toHaveBeenCalled();

    const edit = makeGridEdit();
    const none = setup(edit);
    f2(none.result);
    act(() => none.result.current.onClickPicker());
    expect(none.result.current.editing).not.toBeNull();
    expect(edit.onSetCell).not.toHaveBeenCalled();
  });
});
