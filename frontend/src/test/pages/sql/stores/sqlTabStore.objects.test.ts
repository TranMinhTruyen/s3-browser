import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OBJECTS_TAB_ID, useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';

const ipc = vi.hoisted(() => ({ callIPC: vi.fn(), invalidateLoads: vi.fn(), CloseDbTab: vi.fn() }));

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: ipc.callIPC, invalidateLoads: ipc.invalidateLoads }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({ CloseDbTab: ipc.CloseDbTab }));

const store = () => useSqlTabStore.getState();
const ids = () => Object.keys(store().tabList);
const active = () => store().activeTab;

/** Hai tab SQL và một tab bảng; trả id theo thứ tự [sql1, sql2, table]. */
const threeTabs = () => {
  const sql1 = active();
  store().setTabProfile(sql1, 'p1', 'app');
  store().setQuery(sql1, 'SELECT 1');
  store().addTab();
  const sql2 = active();
  store().setTabProfile(sql2, 'p2', null);
  store().openTableTab('p1', 'app', 'public', 'users');
  return [sql1, sql2, active()];
};

/** Trạng thái lưu được, đưa qua vòng khôi phục giống lúc mở lại app. */
const restore = () => {
  const saved = store().serializeTabs();
  store().reset();
  store().restoreTabs({
    tabs: [],
    activeTab: '',
    sqlTabs: saved.tabs,
    activeSqlTab: saved.activeTab,
    sqlFileEncodings: saved.fileEncodings,
  });
  return saved;
};

beforeEach(() => {
  ipc.callIPC.mockReset().mockResolvedValue(true);
  store().reset();
});

describe('RG-F2-02 SQL tab store with two SQL tabs and one table tab', () => {
  it('closing a SQL tab hands the selection over and closes its connection', () => {
    const [sql1, sql2, table] = threeTabs();
    store().setActiveTab(sql2);

    store().closeTab(sql2);

    expect(ids()).toEqual([sql1, table]);
    expect(active()).toBe(table);
    expect(ipc.callIPC).toHaveBeenCalledWith(ipc.CloseDbTab, [{ tabId: sql2 }]);
  });

  it('reopening: an open table is selected again, a closed one gets a new tab', () => {
    const [sql1, , table] = threeTabs();
    store().setActiveTab(sql1);

    store().openTableTab('p1', 'app', 'public', 'users');
    expect(active()).toBe(table);
    expect(ids()).toHaveLength(3);

    store().closeTab(table);
    store().openTableTab('p1', 'app', 'public', 'users');
    expect(ids()).toHaveLength(3);
    expect(active()).not.toBe(table);
    expect(store().tabList[active()].table).toEqual({ schema: 'public', name: 'users' });
  });

  it('closing a profile removes its table tabs only', () => {
    const [sql1, sql2] = threeTabs();

    store().closeProfileTables('p1');

    expect(ids()).toEqual([sql1, sql2]);
    expect([sql1, sql2]).toContain(active());
  });

  it('save then restore keeps both SQL tabs, their text and the active one; the table tab is not saved', () => {
    const [sql1, sql2] = threeTabs();
    store().setActiveTab(sql2);

    const saved = restore();

    expect(saved.activeTab).toBe(sql2);
    expect(ids()).toEqual([sql1, sql2]);
    expect(active()).toBe(sql2);
    expect(store().tabList[sql1]).toMatchObject({ profileId: 'p1', database: 'app' });
    expect(store().queryByTab[sql1]).toBe('SELECT 1');
  });

  it('save while a table tab is active writes the first SQL tab', () => {
    const [sql1] = threeTabs();

    expect(store().serializeTabs().activeTab).toBe(sql1);
  });
});

describe('F2 step 4: the Objects tab id', () => {
  it('can be made active although it is not in tabList', () => {
    expect(OBJECTS_TAB_ID).toBe('objects');
    const before = ids();

    store().setActiveTab(OBJECTS_TAB_ID);

    expect(active()).toBe('objects');
    expect(ids()).toEqual(before);
  });

  it('closing another tab while on Objects keeps Objects active', () => {
    expect(OBJECTS_TAB_ID).toBe('objects');
    const [sql1, sql2, table] = threeTabs();
    store().setActiveTab(OBJECTS_TAB_ID);

    store().closeTab(table);
    expect(active()).toBe(OBJECTS_TAB_ID);
    expect(ids()).toEqual([sql1, sql2]);

    store().closeProfileTables('p1');
    expect(active()).toBe(OBJECTS_TAB_ID);
  });

  it('closeTab and moveTab ignore the Objects id', () => {
    expect(OBJECTS_TAB_ID).toBe('objects');
    const before = threeTabs();
    store().setActiveTab(OBJECTS_TAB_ID);
    ipc.callIPC.mockClear();

    store().closeTab(OBJECTS_TAB_ID);
    store().moveTab(before[0], OBJECTS_TAB_ID);
    store().moveTab(OBJECTS_TAB_ID, before[0]);

    expect(ids()).toEqual(before);
    expect(active()).toBe(OBJECTS_TAB_ID);
    expect(ipc.callIPC).not.toHaveBeenCalled();
  });

  it('serializeTabs while on Objects writes the first SQL tab and never "objects"', () => {
    expect(OBJECTS_TAB_ID).toBe('objects');
    const [sql1, sql2] = threeTabs();
    store().setActiveTab(OBJECTS_TAB_ID);

    const saved = store().serializeTabs();

    expect(saved.activeTab).toBe(sql1);
    expect(saved.tabs.map(tab => tab.id)).toEqual([sql1, sql2]);
    restore();
    expect(active()).toBe(sql1);
  });

  it('does not count towards the 100 SQL tab limit and can still be entered when full', () => {
    expect(OBJECTS_TAB_ID).toBe('objects');
    for (let i = 1; i < 100; i++) store().addTab();
    expect(ids()).toHaveLength(100);

    store().setActiveTab(OBJECTS_TAB_ID);
    expect(active()).toBe(OBJECTS_TAB_ID);
    store().addTab();
    expect(ids()).toHaveLength(100);
  });
});
