import { act, fireEvent, renderHook } from '@testing-library/react';
import * as AppEvents from '@wails/events';
import { Events } from '@wailsio/runtime';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FkPickerProvider, useFkPicker, useFkPickerContext } from '@/pages/erd/hooks/useFkPicker';
import CreateForeignKeyModal from '@/pages/erd/modals/CreateForeignKeyModal';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { erdRequest, erdTabId, FK_USER, ORDERS, seedErdTab, USERS } from '@/test/_helpers/erd';

vi.mock('@/pages/erd/modals/CreateForeignKeyModal', () => ({ default: { show: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { warning: vi.fn() } }));

const showMock = vi.mocked(CreateForeignKeyModal.show);
const emitMock = vi.mocked(Events.Emit);
const load = vi.fn();
const tabId = erdTabId();
const flush = () => act(async () => {});

const setup = (enabled = true) => {
  const hook = renderHook(({ on }) => useFkPicker(tabId, on), { initialProps: { on: enabled } });
  return { ...hook, current: () => hook.result.current };
};
/** Bật chế độ nối rồi chọn hai cột: orders.user_id → users.id. */
const pickBoth = async (h: ReturnType<typeof setup>) => {
  act(() => h.current().onToggle());
  act(() => h.current().onPickColumn(ORDERS.id, 'user_id'));
  act(() => h.current().onPickColumn(USERS.id, 'id'));
  await flush();
};

describe('useFkPicker', () => {
  beforeEach(() => {
    showMock.mockReset();
    emitMock.mockReset();
    load.mockReset().mockResolvedValue(undefined);
    vi.mocked(toast.warning).mockReset();
    seedErdTab();
    useErdStore.setState({ load } as never);
  });

  describe('state', () => {
    it('starts inactive without a source', () => {
      const h = setup();

      expect(h.current()).toMatchObject({ active: false, source: null });
    });

    it('toggles on and off and forgets the source', () => {
      const h = setup();

      act(() => h.current().onToggle());
      expect(h.current().active).toBe(true);
      act(() => h.current().onPickColumn(ORDERS.id, 'user_id'));
      expect(h.current().source).toEqual({ tableId: ORDERS.id, column: 'user_id' });

      act(() => h.current().onToggle());
      expect(h.current()).toMatchObject({ active: false, source: null });
    });

    it('turning the mode on again starts without a source', () => {
      const h = setup();
      act(() => h.current().onToggle());
      act(() => h.current().onPickColumn(ORDERS.id, 'user_id'));
      act(() => h.current().onToggle());
      act(() => h.current().onToggle());

      expect(h.current()).toMatchObject({ active: true, source: null });
    });

    it('drops the source when the same column is clicked again', () => {
      const h = setup();
      act(() => h.current().onToggle());
      act(() => h.current().onPickColumn(ORDERS.id, 'user_id'));

      act(() => h.current().onPickColumn(ORDERS.id, 'user_id'));

      expect(h.current()).toMatchObject({ active: true, source: null });
      expect(showMock).not.toHaveBeenCalled();
    });

    it('treats the same column name in another table as a different column (the target)', async () => {
      showMock.mockResolvedValue(null);
      const h = setup();
      act(() => h.current().onToggle());
      act(() => h.current().onPickColumn(ORDERS.id, 'id'));

      act(() => h.current().onPickColumn(USERS.id, 'id'));
      await flush();

      expect(showMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('Esc', () => {
    it('drops the source first, then leaves the mode', () => {
      const h = setup();
      act(() => h.current().onToggle());
      act(() => h.current().onPickColumn(ORDERS.id, 'user_id'));

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(h.current()).toMatchObject({ active: true, source: null });

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(h.current()).toMatchObject({ active: false, source: null });
    });

    it('ignores other keys', () => {
      const h = setup();
      act(() => h.current().onToggle());

      fireEvent.keyDown(window, { key: 'Enter' });

      expect(h.current().active).toBe(true);
    });

    it('does not listen while inactive and stops listening after the mode ends', () => {
      const add = vi.spyOn(window, 'addEventListener');
      const remove = vi.spyOn(window, 'removeEventListener');
      const h = setup();
      expect(add.mock.calls.filter(c => c[0] === 'keydown')).toHaveLength(0);

      act(() => h.current().onToggle());
      expect(add.mock.calls.filter(c => c[0] === 'keydown')).toHaveLength(1);
      act(() => h.current().onToggle());

      expect(remove.mock.calls.filter(c => c[0] === 'keydown').length).toBeGreaterThanOrEqual(1);
      add.mockRestore();
      remove.mockRestore();
    });
  });

  describe('enabled', () => {
    it('leaves the mode as soon as the picker is disabled (connection lost, loading, SQLite)', () => {
      const h = setup();
      act(() => h.current().onToggle());
      act(() => h.current().onPickColumn(ORDERS.id, 'user_id'));

      h.rerender({ on: false });

      expect(h.current()).toMatchObject({ active: false, source: null });
    });

    it('does nothing to an inactive picker that is disabled', () => {
      const h = setup(false);

      expect(h.current().active).toBe(false);
    });
  });

  describe('creating the foreign key', () => {
    it('opens the modal with the two columns, the request and the existing names, and leaves the mode', async () => {
      showMock.mockResolvedValue(null);
      const h = setup();

      await pickBoth(h);

      expect(showMock).toHaveBeenCalledWith({
        request: erdRequest(),
        source: { schema: 'public', table: 'orders', column: 'user_id' },
        target: { schema: 'public', table: 'users', column: 'id' },
        existingNames: [FK_USER.name],
      });
      expect(h.current()).toMatchObject({ active: false, source: null });
    });

    it('does nothing more when the modal is cancelled', async () => {
      showMock.mockResolvedValue(null);

      await pickBoth(setup());

      expect(emitMock).not.toHaveBeenCalled();
      expect(load).not.toHaveBeenCalled();
    });

    it('announces the schema change and reloads keeping the positions, with no warning when the foreign key exists', async () => {
      showMock.mockResolvedValue({ status: 'created', name: FK_USER.name.toUpperCase() });

      await pickBoth(setup());

      expect(emitMock).toHaveBeenCalledWith(AppEvents.DbSchemaChanged, { profileId: 'p1', database: 'app' });
      expect(load).toHaveBeenCalledWith(tabId, { keepPositions: true });
      expect(toast.warning).not.toHaveBeenCalled();
    });

    it('warns when the reloaded diagram has no foreign key with that name', async () => {
      showMock.mockResolvedValue({ status: 'created', name: 'fk_missing' });

      await pickBoth(setup());

      expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining('"fk_missing"'));
    });

    it('does not warn when PostgreSQL stored a name longer than 63 bytes cut to 63 bytes', async () => {
      const long = 'a'.repeat(70);
      showMock.mockResolvedValue({ status: 'created', name: long });
      load.mockImplementation(async () => {
        useErdStore.setState(s => ({
          tabs: { ...s.tabs, [tabId]: { ...s.tabs[tabId], fks: [{ ...FK_USER, name: long.slice(0, 63) }] } },
        }));
      });

      await pickBoth(setup());

      expect(toast.warning).not.toHaveBeenCalled();
    });

    it('does not warn for a multi-byte PostgreSQL name stored cut at a character boundary', async () => {
      const long = 'é'.repeat(40);
      showMock.mockResolvedValue({ status: 'created', name: long });
      load.mockImplementation(async () => {
        useErdStore.setState(s => ({
          tabs: { ...s.tabs, [tabId]: { ...s.tabs[tabId], fks: [{ ...FK_USER, name: 'é'.repeat(31) }] } },
        }));
      });

      await pickBoth(setup());

      expect(toast.warning).not.toHaveBeenCalled();
    });

    it('still warns on MySQL when the reloaded diagram has no foreign key with the long name', async () => {
      const mysql = erdRequest({ provider: 'mysql' });
      seedErdTab({}, mysql);
      useErdStore.setState({ load } as never);
      showMock.mockResolvedValue({ status: 'created', name: 'a'.repeat(70) });
      const h = renderHook(() => useFkPicker(erdTabId(mysql), true));
      act(() => h.result.current.onToggle());
      act(() => h.result.current.onPickColumn(ORDERS.id, 'user_id'));
      act(() => h.result.current.onPickColumn(USERS.id, 'id'));
      await flush();

      expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining('a'.repeat(70)));
    });

    it('does not warn when the reload failed (status is not ready)', async () => {
      showMock.mockResolvedValue({ status: 'created', name: 'fk_missing' });
      load.mockImplementation(async () => {
        useErdStore.setState(s => ({ tabs: { ...s.tabs, [tabId]: { ...s.tabs[tabId], status: 'error' } } }));
      });

      await pickBoth(setup());

      expect(toast.warning).not.toHaveBeenCalled();
    });

    it('does not warn when the tab was closed during the reload', async () => {
      showMock.mockResolvedValue({ status: 'created', name: 'fk_missing' });
      load.mockImplementation(async () => {
        useErdStore.setState({ tabs: {}, order: [], activeTab: '' });
      });

      await pickBoth(setup());

      expect(toast.warning).not.toHaveBeenCalled();
    });

    it('reloads after an aborted run (the statement may have finished) but does not warn', async () => {
      showMock.mockResolvedValue({ status: 'aborted' });

      await pickBoth(setup());

      expect(emitMock).toHaveBeenCalledWith(AppEvents.DbSchemaChanged, { profileId: 'p1', database: 'app' });
      expect(load).toHaveBeenCalledWith(tabId, { keepPositions: true });
      expect(toast.warning).not.toHaveBeenCalled();
    });

    it('does not open the modal when a column table is no longer in the tab', async () => {
      const h = setup();
      act(() => h.current().onToggle());
      act(() => h.current().onPickColumn(ORDERS.id, 'user_id'));

      act(() => h.current().onPickColumn('gone/table', 'id'));
      await flush();

      expect(showMock).not.toHaveBeenCalled();
    });

    it('does not open the modal when the source table is no longer in the tab', async () => {
      const h = setup();
      act(() => h.current().onToggle());
      act(() => h.current().onPickColumn('gone/table', 'id'));

      act(() => h.current().onPickColumn(USERS.id, 'id'));
      await flush();

      expect(showMock).not.toHaveBeenCalled();
    });

    it('does not open the modal when the tab is gone', async () => {
      const h = setup();
      act(() => h.current().onToggle());
      act(() => h.current().onPickColumn(ORDERS.id, 'user_id'));
      act(() => useErdStore.setState({ tabs: {}, order: [], activeTab: '' }));

      act(() => h.current().onPickColumn(USERS.id, 'id'));
      await flush();

      expect(showMock).not.toHaveBeenCalled();
    });
  });

  describe('context', () => {
    it('is inert outside a provider', () => {
      const { result } = renderHook(() => useFkPickerContext());

      expect(result.current).toMatchObject({ active: false, source: null });
      expect(() => {
        result.current.onToggle();
        result.current.onPickColumn('t', 'c');
      }).not.toThrow();
    });

    it('gives the value of its provider', () => {
      const value = { active: true, source: null, onToggle: vi.fn(), onPickColumn: vi.fn() };
      const { result } = renderHook(() => useFkPickerContext(), {
        wrapper: ({ children }) => <FkPickerProvider value={value}>{children}</FkPickerProvider>,
      });

      expect(result.current).toBe(value);
    });
  });
});
