import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import JsonDocumentList from '@/components/display/jsonList/JsonDocumentList';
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
const box = (i: number) => screen.getAllByRole('textbox')[i] as HTMLTextAreaElement;

describe('JsonDocumentList', () => {
  // Trả lại giá trị mặc định dù test fail giữa chừng.
  afterEach(() => {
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
});
