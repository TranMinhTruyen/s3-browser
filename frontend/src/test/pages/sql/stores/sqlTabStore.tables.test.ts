import { CloseDbTab } from '@wails/S3Browser/internal/handlers/dbhandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({ CloseDbTab: vi.fn() }));

const store = () => useSqlTabStore.getState();
const ids = () => Object.keys(store().tabList);
const callIPCMock = vi.mocked(callIPC);

/** ID của tab được mở gần nhất (tab đó trở thành tab đang hoạt động). */
const open = (profileId: string, schema: string, name: string, database: string | null = null) => {
  store().openTableTab(profileId, database, schema, name);
  return store().activeTab;
};

describe('sqlTabStore table tabs', () => {
  beforeEach(() => {
    store().reset();
    vi.clearAllMocks();
  });

  describe('openTableTab', () => {
    it('adds a TableStructure tab after the existing ones and activates it', () => {
      const [sql] = ids();
      const tab = open('p1', 'main', 'users');

      expect(ids()).toEqual([sql, tab]);
      expect(store().activeTab).toBe(tab);
      expect(store().tabList[tab]).toEqual({
        profileId: 'p1',
        database: null,
        table: { schema: 'main', name: 'users' },
      });
    });

    it('switches to the tab that already shows the table instead of adding another', () => {
      const first = open('p1', 'main', 'users');
      open('p1', 'main', 'orders');

      store().openTableTab('p1', null, 'main', 'users');

      expect(ids()).toHaveLength(3);
      expect(store().activeTab).toBe(first);
    });

    it.each([
      ['another profile', 'p2', 'main', 'users'],
      ['another schema', 'p1', 'other', 'users'],
      ['another table', 'p1', 'main', 'orders'],
    ])('opens a new tab for %s', (_name, profileId, schema, name) => {
      open('p1', 'main', 'users');
      open(profileId, schema, name);
      expect(ids()).toHaveLength(3);
    });

    it('stores the database of the tab and dedupes per database', () => {
      const sales = open('p1', 'public', 'orders', 'sales');
      const app = open('p1', 'public', 'orders', 'app');

      expect(app).not.toBe(sales);
      expect(ids()).toHaveLength(3);
      expect(store().tabList[sales]).toEqual({
        profileId: 'p1',
        database: 'sales',
        table: { schema: 'public', name: 'orders' },
      });

      store().openTableTab('p1', 'sales', 'public', 'orders');
      expect(ids()).toHaveLength(3);
      expect(store().activeTab).toBe(sales);
    });

    it('does not treat the login database (null) as a named database', () => {
      open('p1', 'public', 'orders', 'sales');
      open('p1', 'public', 'orders');
      expect(ids()).toHaveLength(3);
    });

    it('does not mistake a SQL tab of the same profile for a table tab', () => {
      store().setTabProfile(store().activeTab, 'p1');
      open('p1', 'main', 'users');
      expect(ids()).toHaveLength(2);
    });
  });

  describe('closeProfileTables', () => {
    it('does nothing when the profile has no table tab', () => {
      store().setTabProfile(store().activeTab, 'p1');
      open('p2', 'main', 'users');
      const before = store().tabList;

      store().closeProfileTables('p1');

      expect(store().tabList).toBe(before);
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('closes the table tabs of the profile, keeps the others and tells the backend for each', () => {
      const [sql] = ids();
      const a = open('p1', 'main', 'a');
      const b = open('p1', 'main', 'b');
      const other = open('p2', 'main', 'c');

      store().closeProfileTables('p1');

      expect(ids()).toEqual([sql, other]);
      expect(store().activeTab).toBe(other);
      expect(callIPCMock).toHaveBeenCalledTimes(2);
      expect(callIPCMock).toHaveBeenCalledWith(CloseDbTab, [{ tabId: a }]);
      expect(callIPCMock).toHaveBeenCalledWith(CloseDbTab, [{ tabId: b }]);
    });

    it('with a database, closes only the table tabs of that database', () => {
      const [sql] = ids();
      const sales = open('p1', 'public', 'orders', 'sales');
      const app = open('p1', 'public', 'orders', 'app');
      const login = open('p1', 'public', 'orders');
      const other = open('p2', 'public', 'orders', 'sales');
      callIPCMock.mockClear();

      store().closeProfileTables('p1', 'sales');

      expect(ids()).toEqual([sql, app, login, other]);
      expect(store().tabList[sales]).toBeUndefined();
      expect(callIPCMock).toHaveBeenCalledTimes(1);
      expect(callIPCMock).toHaveBeenCalledWith(CloseDbTab, [{ tabId: sales }]);
    });

    it('with a database, does nothing when no table tab belongs to it', () => {
      open('p1', 'public', 'orders', 'app');
      const before = store().tabList;

      store().closeProfileTables('p1', 'sales');

      expect(store().tabList).toBe(before);
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('with a database, still adds a SQL tab when only table tabs would be left', () => {
      const [sql] = ids();
      const sales = open('p1', 'public', 'orders', 'sales');
      store().closeTab(sql);

      store().closeProfileTables('p1', 'sales');

      const [fresh] = ids();
      expect(ids()).toHaveLength(1);
      expect(fresh).not.toBe(sales);
      expect(store().tabList[fresh]).toEqual({ profileId: null, database: null });
      expect(store().activeTab).toBe(fresh);
    });

    it('keeps the SQL tab that uses the profile', () => {
      const [sql] = ids();
      store().setTabProfile(sql, 'p1');
      open('p1', 'main', 'a');

      store().closeProfileTables('p1');

      expect(ids()).toEqual([sql]);
      expect(store().tabList[sql].profileId).toBe('p1');
      expect(store().activeTab).toBe(sql);
    });

    it('keeps the active tab when it is not closed', () => {
      const [sql] = ids();
      open('p1', 'main', 'a');
      store().setActiveTab(sql);

      store().closeProfileTables('p1');

      expect(store().activeTab).toBe(sql);
    });

    it('moves the active tab to the next tab that stays', () => {
      const [sql] = ids();
      const a = open('p1', 'main', 'a');
      const other = open('p2', 'main', 'b');
      store().setActiveTab(a);

      store().closeProfileTables('p1');

      expect(ids()).toEqual([sql, other]);
      expect(store().activeTab).toBe(other);
    });

    it('falls back to the previous tab that stays when none is after', () => {
      const [sql] = ids();
      const other = open('p2', 'main', 'b');
      open('p1', 'main', 'a');

      store().closeProfileTables('p1');

      expect(ids()).toEqual([sql, other]);
      expect(store().activeTab).toBe(other);
    });

    it('adds a SQL tab and activates it when only table tabs would be left', () => {
      const [sql] = ids();
      const a = open('p1', 'main', 'a');
      store().closeTab(sql);
      expect(ids()).toEqual([a]);

      store().closeProfileTables('p1');

      expect(ids()).toHaveLength(1);
      const [fresh] = ids();
      expect(fresh).not.toBe(a);
      expect(store().tabList[fresh]).toEqual({ profileId: null, database: null });
      expect(store().activeTab).toBe(fresh);
    });

    it('adds a SQL tab but keeps the active tab on the neighbour that stays when only table tabs remain', () => {
      const [sql] = ids();
      const other = open('p2', 'main', 'b');
      const a = open('p1', 'main', 'a');
      store().closeTab(sql);
      callIPCMock.mockClear();

      store().closeProfileTables('p1');

      const tabs = Object.entries(store().tabList);
      expect(tabs.map(([key]) => key)).toHaveLength(2);
      expect(store().tabList[a]).toBeUndefined();
      expect(tabs.filter(([, tab]) => !tab.table)).toHaveLength(1);
      expect(store().activeTab).toBe(other);
    });
  });

  describe('existing behavior with table tabs', () => {
    it('closeTab closes a table tab, moves the active tab and tells the backend', () => {
      const [sql] = ids();
      const tab = open('p1', 'main', 'a');

      store().closeTab(tab);

      expect(ids()).toEqual([sql]);
      expect(store().activeTab).toBe(sql);
      expect(callIPCMock).toHaveBeenCalledWith(CloseDbTab, [{ tabId: tab }]);
    });

    it('moveTab reorders table tabs like any other tab', () => {
      const [sql] = ids();
      const a = open('p1', 'main', 'a');
      const b = open('p1', 'main', 'b');

      store().moveTab(b, sql);

      expect(ids()).toEqual([b, sql, a]);
      expect(store().tabList[b].table).toEqual({ schema: 'main', name: 'b' });
    });

    it('clearProfile also unlinks the table tabs of the profile', () => {
      const tab = open('p1', 'main', 'a');
      store().clearProfile('p1');
      expect(store().tabList[tab].profileId).toBeNull();
    });

    it('clearProfile also clears the database of the tabs it unlinks', () => {
      const tab = open('p1', 'main', 'a', 'sales');
      const other = open('p2', 'main', 'a', 'sales');
      store().clearProfile('p1');
      expect(store().tabList[tab].database).toBeNull();
      expect(store().tabList[other].database).toBe('sales');
    });

    it('setTabProfile closes the backend connection only when the profile really changes', () => {
      const [sql] = ids();
      store().setTabProfile(sql, 'p1');
      expect(callIPCMock).not.toHaveBeenCalled();
      store().setTabProfile(sql, 'p1');
      expect(callIPCMock).not.toHaveBeenCalled();
      store().setTabProfile(sql, 'p2');
      expect(callIPCMock).toHaveBeenCalledWith(CloseDbTab, [{ tabId: sql }]);
    });
  });

  describe('database of a tab', () => {
    it('setTabProfile sets the profile and the database together, and clears the database by default', () => {
      const [sql] = ids();
      store().setTabProfile(sql, 'p1', 'sales');
      expect(store().tabList[sql]).toEqual({ profileId: 'p1', database: 'sales' });

      store().setTabProfile(sql, 'p1', 'sales');
      expect(callIPCMock).not.toHaveBeenCalled();

      store().setTabProfile(sql, 'p2');
      expect(store().tabList[sql]).toEqual({ profileId: 'p2', database: null });
    });

    it('setTabProfile closes the backend connection when only the database changes', () => {
      const [sql] = ids();
      store().setTabProfile(sql, 'p1', 'sales');
      store().setTabProfile(sql, 'p1', 'app');
      expect(callIPCMock).toHaveBeenCalledTimes(1);
      expect(callIPCMock).toHaveBeenCalledWith(CloseDbTab, [{ tabId: sql }]);
    });

    it('setTabProfile on an unknown tab sets nothing and closes nothing', () => {
      store().setTabProfile('nope', 'p1', 'sales');
      expect(store().tabList.nope).toBeUndefined();
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('setTabDatabase changes the database and closes the old backend connection of a tab with a profile', () => {
      const [sql] = ids();
      store().setTabProfile(sql, 'p1', 'sales');

      store().setTabDatabase(sql, 'app');

      expect(store().tabList[sql]).toEqual({ profileId: 'p1', database: 'app' });
      expect(callIPCMock).toHaveBeenCalledTimes(1);
      expect(callIPCMock).toHaveBeenCalledWith(CloseDbTab, [{ tabId: sql }]);
    });

    it('setTabDatabase on a tab without a profile only sets the database', () => {
      const [sql] = ids();
      store().setTabDatabase(sql, 'app');
      expect(store().tabList[sql].database).toBe('app');
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('setTabDatabase does not touch the store when the database is unchanged', () => {
      const [sql] = ids();
      store().setTabProfile(sql, 'p1', 'sales');
      const before = store().tabList;

      store().setTabDatabase(sql, 'sales');

      expect(store().tabList).toBe(before);
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('setTabDatabase can go back to the login database (null)', () => {
      const [sql] = ids();
      store().setTabProfile(sql, 'p1', 'sales');
      store().setTabDatabase(sql, null);
      expect(store().tabList[sql].database).toBeNull();
    });

    it('setTabDatabase ignores an unknown tab', () => {
      store().setTabDatabase('nope', 'app');
      expect(store().tabList.nope).toBeUndefined();
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('serializeTabs adds the database only when the tab has one', () => {
      const [sql] = ids();
      store().setTabProfile(sql, 'p1', 'sales');
      store().addTab();
      const second = ids()[1];
      store().setTabProfile(second, 'p1');

      const { tabs } = store().serializeTabs();

      expect(tabs).toEqual([
        { id: sql, profileId: 'p1', database: 'sales', query: '' },
        { id: second, profileId: 'p1', query: '' },
      ]);
      expect(Object.keys(tabs[1])).toEqual(['id', 'profileId', 'query']);
    });

    it('restoreTabs restores the database, and null when it is missing or empty', () => {
      store().restoreTabs({
        sqlTabs: [
          { id: 'a', profileId: 'p1', database: 'sales', query: 'select 1' },
          { id: 'b', profileId: 'p1', query: '' },
          { id: 'c', profileId: 'p1', database: '', query: '' },
        ],
        activeSqlTab: 'a',
      } as never);

      expect(store().tabList.a).toEqual({ profileId: 'p1', database: 'sales' });
      expect(store().tabList.b).toEqual({ profileId: 'p1', database: null });
      expect(store().tabList.c).toEqual({ profileId: 'p1', database: null });
    });
  });
});
