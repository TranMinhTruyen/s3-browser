import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ObjectsTable from '@/pages/sql/components/objects/ObjectsTable';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

/** Dùng virtualizer thật: chỉ các hàng quanh khung nhìn được mount. */
const VIEWPORT = 320;

const tablesOf = (length: number) =>
  Array.from({ length }, (_, i) => ({ schema: 'public', name: `t${i}`, rows: i, bytes: null, comment: null }));

const renderTable = (length: number) => {
  const tables = tablesOf(length);
  const onOpen = vi.fn();
  renderWithProviders(
    <ObjectsTable
      columns={['name', 'rows']}
      tables={tables}
      sort={null}
      onSort={vi.fn()}
      counts={{}}
      counting={null}
      onOpen={onOpen}
      onToggleCount={vi.fn()}
    />
  );
  return { tables, onOpen };
};

const stubbedScrollTo = HTMLElement.prototype.scrollTo;

beforeEach(() => {
  // jsdom không có layout: cho khung cuộn kích thước và scrollTo để virtualizer cuộn như trên trình duyệt.
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(VIEWPORT);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(100_000);
  HTMLElement.prototype.scrollTo = function (this: HTMLElement, options?: ScrollToOptions | number) {
    // jsdom bỏ qua việc gán scrollTop nên phải khai lại trên chính phần tử.
    Object.defineProperty(this, 'scrollTop', {
      configurable: true,
      writable: true,
      value: (options as ScrollToOptions).top ?? 0,
    });
    // Như trình duyệt, scroll đến sau chứ không nằm trong lượt gọi scrollTo.
    queueMicrotask(() => this.dispatchEvent(new Event('scroll')));
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  HTMLElement.prototype.scrollTo = stubbedScrollTo;
});

describe('ObjectsTable with a virtual list', () => {
  it('still opens the selected table after the arrows have scrolled the clicked row away', async () => {
    const { tables, onOpen } = renderTable(100);

    await userEvent.click(await screen.findByRole('gridcell', { name: 't0' }));
    for (let step = 0; step < 40; step++) {
      await userEvent.keyboard('{ArrowDown}');
    }
    await userEvent.keyboard('{Enter}');

    expect(screen.queryByRole('gridcell', { name: 't0' })).not.toBeInTheDocument();
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(tables[40]);
  });

  it.each([
    ['scrolling', (grid: HTMLElement) => fireEvent.scroll(grid, { target: { scrollTop: 3200 } })],
    ['pressing an arrow', (grid: HTMLElement) => fireEvent.keyDown(grid, { key: 'ArrowDown' })],
  ])('does not build a key for every one of 10,000 tables when %s', async (_, act) => {
    renderTable(10_000);
    await screen.findByRole('gridcell', { name: 't0' });
    const stringify = vi.spyOn(JSON, 'stringify');

    act(screen.getByRole('grid'));

    // Chỉ các hàng đang mount (vài chục) được phép tính khoá.
    expect(stringify.mock.calls.length).toBeLessThan(1000);
  });

  it('gives the grid the keyboard as soon as a row is clicked, without scrolling', async () => {
    renderTable(100);
    const cell = await screen.findByRole('gridcell', { name: 't2' });
    const focus = vi.spyOn(screen.getByRole('grid'), 'focus');

    await userEvent.click(cell);

    expect(screen.getByRole('grid')).toHaveFocus();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(screen.getByRole('row', { selected: true })).toHaveTextContent('t2');
  });

  it.each([
    ['{Enter}', 2],
    ['{ArrowDown}{Enter}', 3],
  ])('still answers %s after the wheel has scrolled the clicked row away', async (keys, opened) => {
    const { tables, onOpen } = renderTable(100);
    await userEvent.click(await screen.findByRole('gridcell', { name: 't2' }));

    // Cuộn bằng con lăn: chỉ có sự kiện scroll, không có phím nào.
    screen.getByRole('grid').scrollTo({ top: 1600 });
    await waitFor(() => expect(screen.queryByRole('gridcell', { name: 't2' })).not.toBeInTheDocument());

    expect(screen.getByRole('grid')).toHaveFocus();
    await userEvent.keyboard(keys);
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(tables[opened]);
  });

  it('leaves the focus on the count button when its icon is clicked', async () => {
    renderTable(100);
    const [button] = await screen.findAllByRole('button', { name: 'Count the exact number of rows' });
    const icon = button.querySelector('svg');
    if (!icon) throw new Error('count button has no icon');

    await userEvent.click(icon);

    expect(button).toHaveFocus();
  });
});
