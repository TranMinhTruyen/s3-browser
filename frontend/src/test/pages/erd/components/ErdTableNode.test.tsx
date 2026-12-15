import { act, fireEvent, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ErdTableNode from '@/pages/erd/components/ErdTableNode';
import { FkPickerProvider, type useFkPickerContext } from '@/pages/erd/hooks/useFkPicker';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { erdColumn, GHOST, ORDERS, seedErdTab, USERS } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@xyflow/react', async () => (await import('@/test/_helpers/xyflowMock')).xyflowMock);

const onPickColumn = vi.fn();
type Picker = ReturnType<typeof useFkPickerContext>;
const picker = (extra: Partial<Picker> = {}): Picker => ({
  active: false,
  source: null,
  onToggle: vi.fn(),
  onPickColumn,
  ...extra,
});

type NodeProps = ComponentProps<typeof ErdTableNode>;
const nodeProps = (id: string, table: typeof ORDERS) => ({ id, data: { table } }) as unknown;

const renderNode = (table = ORDERS, value = picker(), id = table.id) =>
  renderWithProviders(
    <FkPickerProvider value={value}>
      <ErdTableNode {...(nodeProps(id, table) as NodeProps)} />
    </FkPickerProvider>
  );
const columnRow = (name: string) => document.querySelector<HTMLElement>(`[data-column="${name}"]`) as HTMLElement;
const node = (_container?: HTMLElement) => document.querySelector('[data-column]')?.parentElement as HTMLElement;

describe('ErdTableNode', () => {
  beforeEach(() => {
    onPickColumn.mockReset();
    seedErdTab();
  });

  it('shows the bare table name in the header of a table of the schema', () => {
    renderNode(USERS);

    expect(screen.getByText('users')).toBeInTheDocument();
    expect(screen.queryByText('public.users')).not.toBeInTheDocument();
  });

  it('shows schema.table for a ghost table and marks it', () => {
    const { container } = renderNode(GHOST);

    expect(screen.getByText('audit.log')).toBeInTheDocument();
    expect(node(container)).toHaveAttribute('data-ghost', 'true');
  });

  it('does not mark a normal table as ghost', () => {
    const { container } = renderNode(USERS);

    expect(node(container)).not.toHaveAttribute('data-ghost');
  });

  it('shows PK, FK or nothing for the key badge, a star on NOT NULL names and the type', () => {
    renderNode({
      ...USERS,
      columns: [
        erdColumn('a', { pk: true, notNull: true, type: 'uuid' }),
        erdColumn('b', { fk: true }),
        erdColumn('c', { pk: true, fk: true }),
        erdColumn('d', { type: 'text' }),
      ],
    });

    expect(columnRow('a').textContent).toBe('PKa *uuid');
    expect(columnRow('b').textContent).toBe('FKbint');
    // Khoá chính thắng khoá ngoại.
    expect(columnRow('c').textContent).toBe('PKcint');
    expect(columnRow('d').textContent).toBe('dtext');
  });

  it('declares a hidden, non connectable target and source handle for every column', () => {
    renderNode(ORDERS);

    const handles = Array.from(document.querySelectorAll<HTMLElement>('[data-handle]'));
    expect(handles.map(h => `${h.dataset.handle}/${h.dataset.type}/${h.dataset.connectable}`)).toEqual([
      'id:t/target/false',
      'id:s/source/false',
      'user_id:t/target/false',
      'user_id:s/source/false',
    ]);
  });

  it('marks the node selected only when it is the selection of the active tab', () => {
    const { container } = renderNode(ORDERS);
    expect(node(container)).not.toHaveAttribute('data-selected');

    act(() => {
      seedErdTab({ selected: { kind: 'table', id: ORDERS.id } });
    });
    expect(node(container)).toHaveAttribute('data-selected', 'true');
  });

  it('survives having no active tab', () => {
    useErdStore.setState({ tabs: {}, order: [], activeTab: '' });
    const { container } = renderNode(ORDERS);

    expect(node(container)).not.toHaveAttribute('data-selected');
  });

  describe('picking columns', () => {
    it('does nothing on click when the picker is off', () => {
      renderNode(ORDERS);

      fireEvent.click(columnRow('user_id'));

      expect(onPickColumn).not.toHaveBeenCalled();
    });

    it('reports the clicked column and does not let the click reach the diagram', () => {
      const outer = vi.fn();
      const { container } = renderNode(ORDERS, picker({ active: true }));
      document.body.addEventListener('click', outer);

      fireEvent.click(columnRow('user_id'));
      document.body.removeEventListener('click', outer);

      expect(onPickColumn).toHaveBeenCalledWith(ORDERS.id, 'user_id');
      expect(outer).not.toHaveBeenCalled();
      expect(node(container)).toHaveAttribute('data-picking', 'true');
    });

    it('does not let a ghost table be picked, because its other columns are unknown', () => {
      const { container } = renderNode(GHOST, picker({ active: true }));

      fireEvent.click(columnRow('id'));

      expect(onPickColumn).not.toHaveBeenCalled();
      expect(node(container)).not.toHaveAttribute('data-picking');
    });

    it('marks only the chosen source column', () => {
      renderNode(ORDERS, picker({ active: true, source: { tableId: ORDERS.id, column: 'user_id' } }));

      expect(columnRow('user_id')).toHaveAttribute('data-picked', 'true');
      expect(columnRow('id')).not.toHaveAttribute('data-picked');
    });

    it('does not mark a column with the same name in another table', () => {
      renderNode(ORDERS, picker({ active: true, source: { tableId: USERS.id, column: 'id' } }));

      expect(columnRow('id')).not.toHaveAttribute('data-picked');
    });
  });
});
