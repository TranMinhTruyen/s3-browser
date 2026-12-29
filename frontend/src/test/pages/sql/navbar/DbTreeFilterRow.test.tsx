import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DbTreeFilterRow, { DbTreeNoMatchRow } from '@/pages/sql/navbar/DbTreeFilterRow';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const GROUP = 'pg\u001fapp\u001fpublic\u001ftables';
const filters = () => useDbTreeStore.getState().filters;
const input = () => screen.getByRole('textbox', { name: 'Filter by name' });
const clear = () => screen.queryByRole('button', { name: 'Clear filter' });

beforeEach(() => useDbTreeStore.getState().reset());

const renderRow = () => {
  const parent = { key: vi.fn(), click: vi.fn(), double: vi.fn(), menu: vi.fn() };
  renderWithProviders(
    <div
      onKeyDown={parent.key}
      onClick={parent.click}
      onDoubleClick={parent.double}
      onContextMenu={parent.menu}
      role="tree"
      tabIndex={0}
    >
      <DbTreeFilterRow group={GROUP} level={3} />
    </div>
  );
  return parent;
};

describe('DbTreeFilterRow', () => {
  it('writes the typed text to its group and clears it with the button', async () => {
    renderRow();
    expect(clear()).not.toBeInTheDocument();

    await userEvent.type(input(), 'ord');
    expect(filters()).toEqual({ [GROUP]: 'ord' });
    expect(input()).toHaveValue('ord');

    await userEvent.click(clear() as HTMLElement);
    expect(filters()).toEqual({});
    expect(input()).toHaveValue('');
    expect(clear()).not.toBeInTheDocument();
  });

  it('clears the text with Escape', async () => {
    renderRow();

    await userEvent.type(input(), 'ord{Escape}');

    expect(filters()).toEqual({});
    expect(input()).toHaveValue('');
  });

  it('keeps keys and mouse events away from the tree', async () => {
    const parent = renderRow();

    await userEvent.type(input(), 'a{ArrowDown}{Enter}');
    await userEvent.dblClick(input());
    fireEvent.contextMenu(input());

    for (const handler of Object.values(parent)) expect(handler).not.toHaveBeenCalled();
  });
});

describe('DbTreeNoMatchRow', () => {
  it('says that no name matches', () => {
    renderWithProviders(<DbTreeNoMatchRow level={3} />);

    expect(screen.getByText('No matching names')).toBeInTheDocument();
  });
});
