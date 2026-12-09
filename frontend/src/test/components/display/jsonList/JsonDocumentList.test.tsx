import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UiSizeKey } from '@/common/cnst/settingConst';
import { DEFAULT_SETTINGS } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import JsonDocumentList from '@/components/display/jsonList/JsonDocumentList';
import { makeGridEdit } from '@/test/_helpers/dataGrid';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const mocks = vi.hoisted(() => ({
  scale: 1,
  /** Số hàng đang hiển thị trong viewport giả (từ hàng 0); undefined = mọi hàng. */
  visible: undefined as number | undefined,
  last: undefined as undefined | { estimateSize: () => number; getItemKey: (i: number) => number; overscan: number },
  measure: vi.fn(),
}));

vi.mock('@/common/hooks/useUiScale', async importOriginal => ({
  ...(await importOriginal<typeof import('@/common/hooks/useUiScale')>()),
  useUiScale: () => mocks.scale,
}));

// jsdom không có layout: virtualizer giả hiển thị `visible` hàng đầu.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (o: {
    count: number;
    estimateSize: () => number;
    getItemKey: (i: number) => number;
    overscan: number;
    getScrollElement: () => unknown;
  }) => {
    mocks.last = o;
    o.getScrollElement();
    const shown = Math.min(o.count, mocks.visible ?? o.count);
    return {
      measure: mocks.measure,
      measureElement: vi.fn(),
      getTotalSize: () => o.count * o.estimateSize(),
      getVirtualItems: () =>
        Array.from({ length: shown }, (_, i) => ({ key: i, index: i, start: i * o.estimateSize(), size: 100 })),
    };
  },
}));

const docs = (n: number) => Array.from({ length: n }, (_, i) => [`{"n":${i}}`]);
const setSize = (size: UiSizeKey) => act(() => useSettingStore.setState(s => ({ draft: { ...s.draft, size } })));
/** Mantine ghi cỡ ở data-size của số thứ tự (Text) và của khung JSON (root của JsonInput). */
const sizes = () => ({
  num: screen.getByText('1').getAttribute('data-size'),
  json: box(0).closest('[data-size].mantine-JsonInput-root')?.getAttribute('data-size'),
});
const box = (i: number) => screen.getAllByRole('textbox')[i] as HTMLTextAreaElement;

describe('JsonDocumentList', () => {
  // Trả lại giá trị mặc định dù test fail giữa chừng.
  afterEach(() => {
    useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS } });
    mocks.scale = 1;
    mocks.visible = undefined;
  });

  it('shows each document as read-only JSON indented by 2 spaces with its 1-based number', () => {
    renderWithProviders(<JsonDocumentList rows={[['{"a":1,"b":{"c":[1,2]}}'], ['[]']]} nullText="NULL" />);
    expect(box(0).value).toBe('{\n  "a": 1,\n  "b": {\n    "c": [\n      1,\n      2\n    ]\n  }\n}');
    expect(box(0)).toHaveAttribute('readonly');
    expect(box(1).value).toBe('[]');
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it.each([
    ['small', 'sm'],
    ['medium', 'md'],
    ['large', 'lg'],
  ] as const)('renders the JSON box and the number at Mantine size %s -> %s', (size, mantine) => {
    setSize(size);
    renderWithProviders(<JsonDocumentList rows={docs(1)} nullText="NULL" />);
    expect(sizes()).toEqual({ num: mantine, json: mantine });
  });

  it('updates the size while mounted when the UI size changes', () => {
    setSize('small');
    renderWithProviders(<JsonDocumentList rows={docs(1)} nullText="NULL" />);
    expect(sizes()).toEqual({ num: 'sm', json: 'sm' });
    setSize('large');
    expect(sizes()).toEqual({ num: 'lg', json: 'lg' });
    setSize('medium');
    expect(sizes()).toEqual({ num: 'md', json: 'md' });
  });

  it('keeps a value that is not valid JSON as it is', () => {
    renderWithProviders(<JsonDocumentList rows={[['not { json']]} nullText="NULL" />);
    expect(box(0).value).toBe('not { json');
  });

  it.each([
    ['a null cell', [[null]]],
    ['a row without cells', [[]]],
  ])('shows the null text for %s', (_n, rows) => {
    renderWithProviders(<JsonDocumentList rows={rows} nullText="(null)" />);
    expect(box(0).value).toBe('(null)');
  });

  it('renders nothing when there are no rows', () => {
    renderWithProviders(<JsonDocumentList rows={[]} nullText="NULL" />);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('mounts only the rows the virtualizer shows', () => {
    mocks.visible = 3;
    renderWithProviders(<JsonDocumentList rows={docs(50)} nullText="NULL" />);
    expect(screen.getAllByRole('textbox')).toHaveLength(3);
  });

  it.each([
    [0.875, 105],
    [1, 120],
    [1.125, 135],
  ])('estimates an integer row height at scale %d', (scale, px) => {
    mocks.scale = scale;
    renderWithProviders(<JsonDocumentList rows={docs(1)} nullText="NULL" />);
    expect(mocks.last?.estimateSize()).toBe(px);
    expect(mocks.last?.getItemKey(7)).toBe(7);
    expect(mocks.last?.overscan).toBe(4);
  });

  it('remeasures the rows when the UI scale changes', () => {
    mocks.measure.mockClear();
    const { rerender } = renderWithProviders(<JsonDocumentList rows={docs(1)} nullText="NULL" />);
    expect(mocks.measure).not.toHaveBeenCalled();
    mocks.scale = 1.125;
    rerender(<JsonDocumentList rows={docs(1)} nullText="NULL" />);
    expect(mocks.measure).toHaveBeenCalled();
  });

  describe('onEndReached', () => {
    it('asks for more once when the last shown row is within 20 of the end', () => {
      const onEndReached = vi.fn();
      const rows = docs(30);
      const { rerender } = renderWithProviders(
        <JsonDocumentList rows={rows} nullText="NULL" hasMore onEndReached={onEndReached} />
      );
      expect(onEndReached).toHaveBeenCalledTimes(1);
      // Cùng số hàng nhưng effect chạy lại (đang tải rồi xong): không gọi lại.
      rerender(<JsonDocumentList rows={[...rows]} nullText="NULL" hasMore loading onEndReached={onEndReached} />);
      rerender(<JsonDocumentList rows={[...rows]} nullText="NULL" hasMore onEndReached={onEndReached} />);
      expect(onEndReached).toHaveBeenCalledTimes(1);
      // Tải thêm trang: số hàng đổi nên được hỏi tiếp.
      rerender(<JsonDocumentList rows={docs(60)} nullText="NULL" hasMore onEndReached={onEndReached} />);
      expect(onEndReached).toHaveBeenCalledTimes(2);
    });

    it('does not ask while the last shown row is far from the end', () => {
      mocks.visible = 5;
      const onEndReached = vi.fn();
      renderWithProviders(<JsonDocumentList rows={docs(100)} nullText="NULL" hasMore onEndReached={onEndReached} />);
      expect(onEndReached).not.toHaveBeenCalled();
    });

    it.each([
      ['hasMore is false', { hasMore: false }],
      ['hasMore is omitted', {}],
      ['a page is loading', { hasMore: true, loading: true }],
    ])('does not ask when %s', (_n, extra) => {
      const onEndReached = vi.fn();
      renderWithProviders(<JsonDocumentList rows={docs(5)} nullText="NULL" onEndReached={onEndReached} {...extra} />);
      expect(onEndReached).not.toHaveBeenCalled();
    });

    it('does not fail without a handler', () => {
      renderWithProviders(<JsonDocumentList rows={docs(5)} nullText="NULL" hasMore />);
      expect(screen.getAllByRole('textbox')).toHaveLength(5);
    });
  });

  describe('canonical Extended JSON', () => {
    it('prints canonical numbers as bare numbers and keeps NaN in its tag', () => {
      renderWithProviders(
        <JsonDocumentList
          rows={[['{"i":{"$numberInt":"5"},"l":{"$numberLong":"9007199254740993"},"n":{"$numberDouble":"NaN"}}']]}
          nullText="NULL"
        />
      );
      expect(box(0).value).toBe('{\n  "i": 5,\n  "l": 9007199254740993,\n  "n": {\n    "$numberDouble": "NaN"\n  }\n}');
    });
  });

  describe('edit state (display only)', () => {
    const edit = (extra = {}) => makeGridEdit(extra);
    const rowEl = (i: number) => document.querySelector<HTMLElement>(`[data-index="${i}"]`) as HTMLElement;

    it('shows new documents first, with {} for a NULL one, numbered and marked new', () => {
      renderWithProviders(
        <JsonDocumentList rows={docs(1)} nullText="NULL" edit={edit({ newRows: [[null], ['{"x":1}']] })} />
      );
      expect(screen.getAllByRole('textbox')).toHaveLength(3);
      expect(box(0).value).toBe('{}');
      expect(box(1).value).toBe('{\n  "x": 1\n}');
      expect(box(2).value).toBe('{\n  "n": 0\n}');
      expect(rowEl(0)).toHaveAttribute('data-state', 'new');
      expect(screen.getByText('1')).toHaveAttribute('title', 'New row');
      expect(screen.getByText('3')).not.toHaveAttribute('title');
      expect(rowEl(2)).not.toHaveAttribute('data-state');
    });

    it('shows the edited text of an edited document and marks it edited', () => {
      renderWithProviders(
        <JsonDocumentList
          rows={docs(2)}
          nullText="NULL"
          edit={edit({ edited: new Map([[1, new Map([[0, '{"n":99}']])]]) })}
        />
      );
      expect(box(0).value).toBe('{\n  "n": 0\n}');
      expect(box(1).value).toBe('{\n  "n": 99\n}');
      expect(rowEl(1)).toHaveAttribute('data-state', 'edited');
      expect(screen.getByText('2')).toHaveAttribute('title', 'Edited row');
      expect(rowEl(0)).not.toHaveAttribute('data-state');
    });

    it('dims a deleted document, which wins over an edit, and keeps every box read only', () => {
      renderWithProviders(
        <JsonDocumentList
          rows={docs(2)}
          nullText="NULL"
          edit={edit({ deleted: new Set([0]), edited: new Map([[0, new Map([[0, '{"n":5}']])]]) })}
        />
      );
      expect(rowEl(0)).toHaveAttribute('data-state', 'deleted');
      expect(rowEl(0)).toHaveStyle({ opacity: '0.5' });
      expect(screen.getByText('1')).toHaveAttribute('title', 'Row to delete');
      expect(rowEl(1).style.opacity).toBe('');
      expect(box(0)).toHaveAttribute('readonly');
      expect(box(1)).toHaveAttribute('readonly');
    });

    it('keeps the original text when the edited cell is missing, and shows NULL for a missing row', () => {
      renderWithProviders(
        <JsonDocumentList
          rows={[['{"a":1}'], [null]]}
          nullText="(null)"
          edit={edit({ edited: new Map([[0, new Map([[3, 'zzz']])]]) })}
        />
      );
      expect(box(0).value).toBe('{\n  "a": 1\n}');
      expect(box(1).value).toBe('(null)');
      expect(rowEl(0)).toHaveAttribute('data-state', 'edited');
    });

    it('asks for more by counting only the loaded rows', () => {
      const onEndReached = vi.fn();
      renderWithProviders(
        <JsonDocumentList
          rows={docs(30)}
          nullText="NULL"
          hasMore
          onEndReached={onEndReached}
          edit={edit({ newRows: [[null], [null], [null]] })}
        />
      );
      expect(onEndReached).toHaveBeenCalledTimes(1);
    });

    it('does not ask while new rows fill the visible part and the loaded rows are far away', () => {
      mocks.visible = 4;
      const onEndReached = vi.fn();
      renderWithProviders(
        <JsonDocumentList
          rows={docs(100)}
          nullText="NULL"
          hasMore
          onEndReached={onEndReached}
          edit={edit({ newRows: [[null], [null], [null]] })}
        />
      );
      expect(onEndReached).not.toHaveBeenCalled();
    });
  });
});
