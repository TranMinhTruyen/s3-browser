import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import ErdObjectList from '@/pages/erd/components/ErdObjectList';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { DETAIL_MIN_ZOOM, erdNodeSize } from '@/pages/erd/utils/erdLayout';
import { erdTabId, FK_USER, GHOST, ORDERS, seedErdTab, USERS } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { flow } from '@/test/_helpers/xyflowMock';

vi.mock('@xyflow/react', async () => (await import('@/test/_helpers/xyflowMock')).xyflowMock);
const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock('motion/react', async importOriginal => ({
  ...(await importOriginal<typeof import('motion/react')>()),
  useReducedMotion: () => motion.reduced,
}));
// jsdom không có layout nên mock tính kích thước mỗi hàng bằng `estimateSize` và render mọi hàng.
const virtual = vi.hoisted(() => ({ measure: vi.fn(), sizes: [] as number[] }));
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: {
    count: number;
    getItemKey: (i: number) => string;
    estimateSize: (i: number) => number;
  }) => {
    const sizes = Array.from({ length: options.count }, (_, index) => options.estimateSize(index));
    virtual.sizes = sizes;
    return {
      measure: () => virtual.measure(),
      getVirtualItems: () =>
        sizes.map((size, index) => ({
          key: options.getItemKey(index),
          index,
          size,
          start: sizes.slice(0, index).reduce((sum, s) => sum + s, 0),
        })),
      getTotalSize: () => sizes.reduce((sum, s) => sum + s, 0),
    };
  },
}));

const select = vi.fn();
const tabId = erdTabId();
const renderList = () => renderWithProviders(<ErdObjectList tabId={tabId} />);
const search = () => screen.getByRole('searchbox', { name: 'Search tables and foreign keys' });
const items = () => screen.queryAllByRole('button').filter(b => b.dataset.index !== undefined);
const labels = () => items().map(b => b.textContent);

describe('ErdObjectList', () => {
  beforeEach(() => {
    flow.reset();
    select.mockReset();
    motion.reduced = false;
    virtual.measure.mockReset();
    useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS } });
    seedErdTab({ tables: [USERS, ORDERS, GHOST] });
    useErdStore.setState({ select } as never);
  });

  describe('listing', () => {
    it('shows two groups with their counts, tables first (a ghost table with its schema) then foreign keys', () => {
      renderList();

      expect(screen.getByText('Tables (3)')).toBeInTheDocument();
      expect(screen.getByText('Foreign keys (1)')).toBeInTheDocument();
      expect(labels()).toEqual(['users', 'orders', 'audit.log', FK_USER.name]);
    });

    it('shows empty groups for an empty diagram', () => {
      seedErdTab({ tables: [], fks: [] });
      renderList();

      expect(screen.getByText('Tables (0)')).toBeInTheDocument();
      expect(screen.getByText('Foreign keys (0)')).toBeInTheDocument();
      expect(items()).toHaveLength(0);
    });

    it('sizes the rows with the interface size', () => {
      useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS, size: 'large' } });
      renderList();

      expect(new Set(virtual.sizes)).toEqual(new Set([36]));
    });

    it('measures the rows again when the interface size changes', () => {
      renderList();
      expect(virtual.measure).not.toHaveBeenCalled();

      act(() => useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS, size: 'small' } }));

      expect(virtual.measure).toHaveBeenCalled();
    });

    it('marks the selected row (table or foreign key) as pressed', () => {
      seedErdTab({ tables: [USERS, ORDERS, GHOST], selected: { kind: 'fk', id: FK_USER.id } });
      renderList();

      expect(screen.getByRole('button', { name: FK_USER.name })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'users' })).toHaveAttribute('aria-pressed', 'false');
    });

    it('does not mix a table and a foreign key that share an id', () => {
      seedErdTab({
        tables: [USERS],
        fks: [{ ...FK_USER, id: USERS.id }],
        selected: { kind: 'table', id: USERS.id },
      });
      renderList();

      expect(screen.getByRole('button', { name: 'users' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: FK_USER.name })).toHaveAttribute('aria-pressed', 'false');
    });
  });

  describe('search', () => {
    it('filters tables and foreign keys by name, ignoring case and surrounding spaces, and updates the counts', async () => {
      renderList();

      await userEvent.type(search(), '  USER ');

      expect(await screen.findByText('Tables (1)')).toBeInTheDocument();
      expect(screen.getByText('Foreign keys (1)')).toBeInTheDocument();
      expect(labels()).toEqual(['users', FK_USER.name]);
    });

    it('matches the schema of a ghost table, since that is what the row shows', async () => {
      renderList();

      await userEvent.type(search(), 'audit');

      expect(await screen.findByText('Tables (1)')).toBeInTheDocument();
      expect(labels()).toEqual(['audit.log']);
    });

    it('shows no item when nothing matches', async () => {
      renderList();

      await userEvent.type(search(), 'zzz');

      expect(await screen.findByText('Tables (0)')).toBeInTheDocument();
      expect(screen.getByText('Foreign keys (0)')).toBeInTheDocument();
      expect(items()).toHaveLength(0);
    });

    it('has a clear button only when there is text, and it restores the full list', async () => {
      renderList();
      expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();

      await userEvent.type(search(), 'ord');
      await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

      expect(search()).toHaveValue('');
      expect(await screen.findByText('Tables (3)')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    });
  });

  describe('clicking a row', () => {
    const center = (table: typeof ORDERS, position: { x: number; y: number }) => {
      const { width, height } = erdNodeSize(table);
      return [position.x + width / 2, position.y + height / 2];
    };

    beforeEach(() => {
      flow.api.getNode.mockImplementation((id: string) =>
        id === ORDERS.id
          ? { id, position: { x: 300, y: 40 } }
          : id === USERS.id
            ? { id, position: { x: 10, y: 20 } }
            : undefined
      );
      flow.api.getZoom.mockReturnValue(1.7);
    });

    it('selects the table and centers the diagram on it, keeping the zoom', async () => {
      renderList();

      await userEvent.click(screen.getByRole('button', { name: 'orders' }));

      expect(select).toHaveBeenCalledWith(tabId, { kind: 'table', id: ORDERS.id });
      const [x, y] = center(ORDERS, { x: 300, y: 40 });
      expect(flow.api.setCenter).toHaveBeenCalledWith(x, y, { zoom: 1.7, duration: 300, interpolate: 'linear' });
    });

    it('selects a foreign key and fits both its tables, at most at the current zoom', async () => {
      renderList();

      await userEvent.click(screen.getByRole('button', { name: FK_USER.name }));

      expect(select).toHaveBeenCalledWith(tabId, { kind: 'fk', id: FK_USER.id });
      expect(flow.api.fitView).toHaveBeenCalledWith({
        nodes: [{ id: ORDERS.id }, { id: USERS.id }],
        includeHiddenNodes: true,
        maxZoom: 1.7,
        duration: 300,
        interpolate: 'linear',
      });
      expect(flow.api.setCenter).not.toHaveBeenCalled();
    });

    it('lets a foreign key zoom back in to 1 after a distant one zoomed the diagram out', async () => {
      flow.api.getZoom.mockReturnValue(0.1);
      renderList();

      await userEvent.click(screen.getByRole('button', { name: FK_USER.name }));

      expect(flow.api.fitView).toHaveBeenCalledWith(expect.objectContaining({ maxZoom: 1 }));
    });

    it('zooms in on a table until its columns are drawn when the diagram is zoomed out too far', async () => {
      flow.api.getZoom.mockReturnValue(0.1);
      renderList();

      await userEvent.click(screen.getByRole('button', { name: 'orders' }));

      const [x, y] = center(ORDERS, { x: 300, y: 40 });
      expect(flow.api.setCenter).toHaveBeenCalledWith(x, y, expect.objectContaining({ zoom: DETAIL_MIN_ZOOM }));
    });

    it('fits a self-referencing foreign key on its single table', async () => {
      seedErdTab({
        tables: [USERS, ORDERS, GHOST],
        fks: [{ ...FK_USER, sourceId: ORDERS.id, targetId: ORDERS.id }],
      });
      renderList();

      await userEvent.click(screen.getByRole('button', { name: FK_USER.name }));

      expect(flow.api.fitView).toHaveBeenCalledWith(
        expect.objectContaining({ nodes: [{ id: ORDERS.id }, { id: ORDERS.id }], maxZoom: 1.7 })
      );
    });

    it('fits a foreign key without animation when the user prefers reduced motion', async () => {
      motion.reduced = true;
      renderList();

      await userEvent.click(screen.getByRole('button', { name: FK_USER.name }));

      expect(flow.api.fitView).toHaveBeenCalledWith(expect.objectContaining({ duration: 0, interpolate: 'linear' }));
    });

    it('selects a foreign key but does not move when its source table is not in the diagram', async () => {
      seedErdTab({
        tables: [USERS, ORDERS, GHOST],
        fks: [{ ...FK_USER, sourceId: GHOST.id }],
      });
      renderList();

      await userEvent.click(screen.getByRole('button', { name: FK_USER.name }));

      expect(select).toHaveBeenCalledWith(tabId, { kind: 'fk', id: FK_USER.id });
      expect(flow.api.fitView).not.toHaveBeenCalled();
      expect(flow.api.setCenter).not.toHaveBeenCalled();
    });

    it('moves without animation when the user prefers reduced motion', async () => {
      motion.reduced = true;
      renderList();

      await userEvent.click(screen.getByRole('button', { name: 'users' }));

      expect(flow.api.setCenter).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), {
        zoom: 1.7,
        duration: 0,
        interpolate: 'linear',
      });
    });

    it('selects but does not move when the node is not in the diagram', async () => {
      renderList();

      await userEvent.click(screen.getByRole('button', { name: 'audit.log' }));

      expect(select).toHaveBeenCalledWith(tabId, { kind: 'table', id: GHOST.id });
      expect(flow.api.setCenter).not.toHaveBeenCalled();
    });

    it('selects but does not move when the table was removed from the tab meanwhile', async () => {
      renderList();
      const button = screen.getByRole('button', { name: 'orders' });
      flow.api.getNode.mockReturnValue({ id: 'x', position: { x: 0, y: 0 } });
      act(() => useErdStore.setState(s => ({ tabs: { ...s.tabs, [tabId]: { ...s.tabs[tabId], tables: [USERS] } } })));

      fireEvent.click(button);

      expect(flow.api.setCenter).not.toHaveBeenCalled();
    });

    it('ignores a click that does not land on an item row', () => {
      renderList();
      const button = screen.getByRole('button', { name: 'orders' });
      button.dataset.index = '0';

      fireEvent.click(button);

      expect(select).not.toHaveBeenCalled();
      expect(within(document.body).queryByText('Tables (3)')).toBeInTheDocument();
    });
  });

  it('SP-22 F8 (guard): the search clear button keeps no background', async () => {
    renderList();

    await userEvent.type(search(), 'ord');

    expect(screen.getByRole('button', { name: 'Clear' })).toHaveClass('ds-quiet');
  });
});
