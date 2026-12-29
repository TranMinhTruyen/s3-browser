import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ObjectRow from '@/pages/sql/components/objects/ObjectRow';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const TABLE = { schema: 'public', name: 'users', rows: 1234567, bytes: 2048, comment: 'people' };
const COUNT = 'Count the exact number of rows';

const renderRow = (props: Partial<Parameters<typeof ObjectRow>[0]> = {}) => {
  const handlers = { onSelect: vi.fn(), onOpen: vi.fn(), onToggleCount: vi.fn() };
  renderWithProviders(
    <ObjectRow
      table={TABLE}
      columns={['name', 'schema', 'rows', 'size', 'comment']}
      count={undefined}
      counting={false}
      selected={false}
      height={32}
      top={0}
      {...handlers}
      {...props}
    />
  );
  return handlers;
};

const cells = () => screen.getAllByRole('gridcell').map(cell => cell.textContent);

describe('ObjectRow', () => {
  it('shows one cell per column in order', () => {
    renderRow();

    expect(cells()).toEqual(['users', 'public', (1234567).toLocaleString(), '2.00 KiB', 'people']);
  });

  it('shows a dash for every missing value', () => {
    renderRow({ table: { schema: '', name: 'users', rows: null, bytes: null, comment: '' } });

    expect(cells()).toEqual(['users', '—', '—', '—', '—']);
  });

  it.each([true, false])('exposes the selection state %s', selected => {
    renderRow({ selected });

    expect(screen.getByRole('row')).toHaveAttribute('aria-selected', String(selected));
  });

  it('selects on click and opens on double click', async () => {
    const { onSelect, onOpen } = renderRow();

    await userEvent.click(screen.getByText('users'));
    expect(onSelect).toHaveBeenCalledWith(TABLE);
    expect(onOpen).not.toHaveBeenCalled();

    await userEvent.dblClick(screen.getByText('users'));
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(TABLE);
  });

  it('counts from the button without opening the table, even on a double click', async () => {
    const { onToggleCount, onOpen } = renderRow();

    await userEvent.dblClick(screen.getByRole('button', { name: COUNT }));

    expect(onToggleCount).toHaveBeenCalledWith(TABLE);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('shows the exact count in place of the estimate, marked by a tooltip', async () => {
    renderRow({ count: 0 });

    expect(cells()[2]).toBe('0');
    await userEvent.hover(screen.getByText('0'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Exact count');
  });

  it('offers to cancel while counting', async () => {
    const { onToggleCount } = renderRow({ counting: true });

    expect(screen.queryByRole('button', { name: COUNT })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Counting. Click to cancel' }));
    expect(onToggleCount).toHaveBeenCalledWith(TABLE);
  });
});
