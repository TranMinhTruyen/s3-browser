import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({ CloseDbTab: vi.fn() }));

const store = () => useSqlTabStore.getState();
const ids = () => Object.keys(store().tabList);

describe('sqlTabStore query and persistence', () => {
  beforeEach(() => store().reset());

  describe('setQuery', () => {
    it('stores the query of a SQL tab', () => {
      const [id] = ids();
      store().setQuery(id, 'select 1');
      expect(store().queryByTab[id]).toBe('select 1');
    });

    it('ignores an unknown tab, a table tab and an unchanged query', () => {
      const [id] = ids();
      store().setQuery(id, 'select 1');
      const before = store().queryByTab;

      store().setQuery('nope', 'x');
      store().setQuery(id, 'select 1');
      expect(store().queryByTab).toBe(before);

      store().openTableTab('p1', null, 'main', 'users');
      const table = store().activeTab;
      const withTable = store().queryByTab;
      store().setQuery(table, 'x');
      expect(store().queryByTab).toBe(withTable);
    });
  });

  describe('serializeTabs', () => {
    it('keeps the active SQL tab, and skips table tabs', () => {
      const [first] = ids();
      store().addTab();
      const second = store().activeTab;
      store().setQuery(second, 'select 2');
      store().openTableTab('p1', null, 'main', 'users');

      expect(store().serializeTabs()).toEqual({
        tabs: [
          { id: first, profileId: null, query: '' },
          { id: second, profileId: null, query: 'select 2' },
        ],
        activeTab: first,
      });
    });

    it('keeps the active tab when it is a SQL tab, and gives an empty query when there is none', () => {
      const [id] = ids();
      useSqlTabStore.setState({ queryByTab: {} });
      expect(store().serializeTabs()).toEqual({ tabs: [{ id, profileId: null, query: '' }], activeTab: id });
    });

    it('returns an empty active tab when there is no SQL tab', () => {
      useSqlTabStore.setState({
        tabList: { t: { profileId: 'p1', database: null, table: { schema: 'main', name: 'users' } } as never },
        activeTab: 't',
      });
      expect(store().serializeTabs()).toEqual({ tabs: [], activeTab: '' });
    });
  });

  describe('restoreTabs', () => {
    it.each([
      ['no saved tabs', {}],
      ['an empty list', { sqlTabs: [] }],
      ['only table tabs', { sqlTabs: [{ id: 'a', table: { schema: 's', name: 'n' } }] }],
      ['tabs without an id', { sqlTabs: [{ id: '', query: 'x' }] }],
      [
        'duplicate ids',
        {
          sqlTabs: [
            { id: 'a', query: '' },
            { id: 'a', query: '' },
          ],
        },
      ],
    ])('keeps the current tabs for %s', (_n, saved) => {
      const before = store().tabList;
      store().restoreTabs(saved as never);
      expect(store().tabList).toBe(before);
    });

    it('restores profile, query and active tab, with defaults for missing fields', () => {
      store().restoreTabs({
        sqlTabs: [{ id: 'a' }, { id: 'b', profileId: 'p1', query: 'select 1' }],
        activeSqlTab: 'b',
      } as never);

      expect(store().tabList).toEqual({
        a: { profileId: null, database: null },
        b: { profileId: 'p1', database: null },
      });
      expect(store().queryByTab).toEqual({ a: '', b: 'select 1' });
      expect(store().activeTab).toBe('b');
    });

    it.each([
      ['missing', undefined],
      ['unknown', 'zzz'],
    ])('activates the first tab when the saved active tab is %s', (_n, activeSqlTab) => {
      store().restoreTabs({ sqlTabs: [{ id: 'a' }, { id: 'b' }], activeSqlTab } as never);
      expect(store().activeTab).toBe('a');
    });
  });
});
