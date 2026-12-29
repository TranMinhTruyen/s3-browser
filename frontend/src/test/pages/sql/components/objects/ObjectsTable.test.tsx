import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ObjectsTable from '@/pages/sql/components/objects/ObjectsTable';
import { tableKey } from '@/pages/sql/hooks/useTableStats';
import { hoverCutText } from '@/test/_helpers/cutText';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@tanstack/react-virtual', async () => ({
  useVirtualizer: (await import('@/test/_helpers/virtualizerMock')).useAllItemsVirtualizer,
}));

const TABLES = ['a', 'b', 'c'].map((name, i) => ({ schema: 'public', name, rows: i, bytes: null, comment: null }));

type Props = Parameters<typeof ObjectsTable>[0];

const renderTable = (props: Partial<Props> = {}) => {
  const handlers = { onSort: vi.fn(), onOpen: vi.fn(), onToggleCount: vi.fn() };
  renderWithProviders(
    <ObjectsTable
      columns={['name', 'rows']}
      tables={TABLES}
      sort={null}
      counts={{}}
      counting={null}
      {...handlers}
      {...props}
    />
  );
  return handlers;
};

const selected = () =>
  screen.queryAllByRole('row', { selected: true }).map(row => row.querySelector('[role="gridcell"]')?.textContent);

/** Nhấn phím khi lưới đang giữ focus, không bấm chuột vào hàng nào. */
const press = async (keys: string) => {
  screen.getByRole('grid').focus();
  await userEvent.keyboard(keys);
};

describe('ObjectsTable', () => {
  it('shows a header per column and a row per table', () => {
    renderTable();

    expect(screen.getAllByRole('columnheader').map(cell => cell.textContent)).toEqual(['Name', 'Rows (estimated)']);
    expect(screen.getAllByRole('row')).toHaveLength(4);
  });

  it.each([
    [false, 'ascending'],
    [true, 'descending'],
  ])('marks only the sorted header (descending %s)', (descending, expected) => {
    renderTable({ sort: { column: 'rows', descending } });

    const [name, rows] = screen.getAllByRole('columnheader');
    expect(rows).toHaveAttribute('aria-sort', expected);
    expect(name).toHaveAttribute('aria-sort', 'none');
  });

  it('asks to sort by the clicked column', async () => {
    const { onSort } = renderTable();

    await userEvent.click(screen.getByRole('button', { name: 'Rows (estimated)' }));

    expect(onSort).toHaveBeenCalledExactlyOnceWith('rows');
  });

  it.each([
    ['{ArrowDown}', 'a'],
    ['{ArrowUp}', 'a'],
    ['{ArrowDown}{ArrowDown}', 'b'],
    ['{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}', 'c'],
    ['{ArrowDown}{ArrowUp}{ArrowUp}', 'a'],
  ])('moves the selection with %s and stays inside the list', async (keys, expected) => {
    renderTable();

    await press(keys);

    expect(selected()).toEqual([expected]);
  });

  it('opens only when a row is selected', async () => {
    const { onOpen } = renderTable();

    await press('{Enter}x');
    expect(onOpen).not.toHaveBeenCalled();
    expect(selected()).toEqual([]);

    await press('{ArrowDown}{Enter}');
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(TABLES[0]);
  });

  it('leaves keys pressed on a button to that button', async () => {
    const { onOpen, onToggleCount } = renderTable();
    await press('{ArrowDown}');

    screen.getAllByRole('button', { name: 'Count the exact number of rows' })[1].focus();
    await userEvent.keyboard('{ArrowDown}{Enter}');

    expect(onToggleCount).toHaveBeenCalledExactlyOnceWith(TABLES[1]);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('keeps the keyboard on the grid after a row was clicked and an arrow moved the selection', async () => {
    const { onOpen } = renderTable();

    await userEvent.click(screen.getByRole('gridcell', { name: 'a' }));
    await userEvent.keyboard('{ArrowDown}');

    expect(screen.getByRole('grid')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(TABLES[1]);
  });

  it('shows the whole column label in a tooltip when the header is cut', async () => {
    renderTable();

    expect(await hoverCutText(screen.getByText('Rows (estimated)'))).toHaveTextContent('Rows (estimated)');
  });

  it('puts the count and the loader on their own rows', () => {
    renderTable({ counts: { [tableKey(TABLES[0])]: 99 }, counting: tableKey(TABLES[2]) });

    const [, first, , third] = screen.getAllByRole('row');
    expect(first).toHaveTextContent('99');
    expect(third).toContainElement(screen.getByRole('button', { name: 'Counting. Click to cancel' }));
  });
});
