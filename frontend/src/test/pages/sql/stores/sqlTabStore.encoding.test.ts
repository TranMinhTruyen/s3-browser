import { ReadSqlFile, SaveSqlFile } from '@wails/S3Browser/internal/handlers/dbhandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { MAX_FILE_ENCODINGS, type SqlTabFile } from '@/pages/sql/utils/sqlFile';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  ChooseSqlFiles: vi.fn(),
  ChooseSqlSavePath: vi.fn(),
  CloseDbTab: vi.fn(),
  ReadSqlFile: vi.fn(),
  SaveSqlFile: vi.fn(),
  StatSqlFiles: vi.fn(),
}));
vi.mock('@/components/modals/confirm/ConfirmModal', () => ({ default: { show: vi.fn() } }));
vi.mock('@/pages/sql/modals/fileChoice/SqlFileChoiceModal', () => ({ default: { show: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { warning: vi.fn() } }));

const store = () => useSqlTabStore.getState();
const readMock = vi.mocked(ReadSqlFile);
const saveMock = vi.mocked(SaveSqlFile);

const A = 'C:\\Dir\\A.sql';
const KEY_A = 'c:\\dir\\a.sql';

const readOut = (over: Record<string, unknown> = {}) =>
  ({
    content: 'SELECT 1',
    encoding: 'UTF-8',
    bom: false,
    eol: 'crlf',
    stamp: '1:1',
    malformed: false,
    ...over,
  }) as never;

const putFileTab = (id: string, over: Partial<SqlTabFile> = {}) => {
  useSqlTabStore.setState(s => {
    s.tabList[id] = {
      profileId: null,
      database: null,
      file: { path: A, encoding: 'UTF-8', bom: false, eol: 'crlf', stamp: '1:1', dirty: false, ...over },
    };
    s.queryByTab[id] = 'SELECT 1';
    s.activeTab = id;
  });
  return id;
};

const fullMap = () =>
  Object.fromEntries(Array.from({ length: MAX_FILE_ENCODINGS }, (_, i) => [`c:\\f${i}.sql`, 'GBK']));

describe('sqlTabStore remembered file encodings', () => {
  beforeEach(() => {
    vi.mocked(callIPC).mockImplementation((async (fn: (...a: unknown[]) => unknown, args: unknown[]) =>
      fn(...args)) as never);
    readMock.mockReset();
    saveMock.mockReset();
    store().reset();
  });

  describe('remember on save', () => {
    it('saveWithEncoding remembers a non-UTF-8 encoding under the normalised path', async () => {
      const id = putFileTab('f1');
      saveMock.mockResolvedValue({ status: 'saved', stamp: 's' } as never);

      await store().saveWithEncoding(id, 'Shift_JIS');

      expect(store().fileEncodings).toEqual({ [KEY_A]: 'Shift_JIS' });
    });

    it('saving again as UTF-8 removes the entry', async () => {
      const id = putFileTab('f1', { encoding: 'Shift_JIS' });
      useSqlTabStore.setState({ fileEncodings: { [KEY_A]: 'Shift_JIS', 'c:\\other.sql': 'GBK' } });
      saveMock.mockResolvedValue({ status: 'saved', stamp: 's' } as never);

      await store().saveWithEncoding(id, 'UTF-8');

      expect(store().fileEncodings).toEqual({ 'c:\\other.sql': 'GBK' });
    });

    it('plain save keeps the tab encoding remembered and moves it to the newest', async () => {
      const id = putFileTab('f1', { encoding: 'GBK' });
      useSqlTabStore.setState({ fileEncodings: { [KEY_A]: 'GBK', 'c:\\other.sql': 'Big5' } });
      saveMock.mockResolvedValue({ status: 'saved', stamp: 's' } as never);

      await store().saveTab(id, 'save');

      expect(Object.keys(store().fileEncodings)).toEqual(['c:\\other.sql', KEY_A]);
    });

    it('a failed save leaves the map untouched', async () => {
      const id = putFileTab('f1');
      saveMock.mockResolvedValue({ status: 'error' } as never);

      await store().saveWithEncoding(id, 'Shift_JIS');

      expect(store().fileEncodings).toEqual({});
    });
  });

  describe('remember on reopen', () => {
    it('stores the encoding returned by the reopen', async () => {
      const id = putFileTab('f1');
      readMock.mockResolvedValue(readOut({ encoding: 'EUC-JP' }));

      await store().reopenTab(id, 'EUC-JP');

      expect(store().fileEncodings).toEqual({ [KEY_A]: 'EUC-JP' });
    });

    it('reopening as UTF-8 removes the entry', async () => {
      const id = putFileTab('f1', { encoding: 'EUC-JP' });
      useSqlTabStore.setState({ fileEncodings: { [KEY_A]: 'EUC-JP' } });
      readMock.mockResolvedValue(readOut({ encoding: 'UTF-8' }));

      await store().reopenTab(id, 'UTF-8');

      expect(store().fileEncodings).toEqual({});
    });
  });

  describe('openFiles uses the remembered encoding', () => {
    const remember = (encoding: string, key = KEY_A) => useSqlTabStore.setState({ fileEncodings: { [key]: encoding } });
    const opened = () => store().tabList[store().activeTab].file?.encoding;

    it('ASCII UTF-8 file with a remembered Shift_JIS opens as Shift_JIS (case and slash insensitive)', async () => {
      remember('Shift_JIS');
      readMock.mockResolvedValue(readOut());

      await store().openFiles(['c:/dir/a.sql']);

      expect(opened()).toBe('Shift_JIS');
    });

    it('keeps UTF-8 when nothing is remembered for the file', async () => {
      remember('Shift_JIS', 'c:\\dir\\other.sql');
      readMock.mockResolvedValue(readOut());

      await store().openFiles([A]);

      expect(opened()).toBe('UTF-8');
    });

    it('keeps the detected encoding when the content has non-ASCII characters', async () => {
      remember('Shift_JIS');
      readMock.mockResolvedValue(readOut({ content: 'SELECT \u00e9' }));

      await store().openFiles([A]);

      expect(opened()).toBe('UTF-8');
    });

    it('ignores a remembered UTF-16 encoding', async () => {
      remember('UTF-16LE');
      readMock.mockResolvedValue(readOut());

      await store().openFiles([A]);

      expect(opened()).toBe('UTF-8');
    });

    it('ignores the remembered encoding when the file has a BOM', async () => {
      remember('Shift_JIS');
      readMock.mockResolvedValue(readOut({ bom: true }));

      await store().openFiles([A]);

      expect(opened()).toBe('UTF-8');
    });

    it('keeps a detected non-UTF-8 encoding', async () => {
      remember('Shift_JIS');
      readMock.mockResolvedValue(readOut({ encoding: 'GBK' }));

      await store().openFiles([A]);

      expect(opened()).toBe('GBK');
    });
  });

  describe('limit and ordering', () => {
    it('keeps at most 200 entries, dropping the oldest', async () => {
      useSqlTabStore.setState({ fileEncodings: fullMap() });
      const id = putFileTab('f1');
      saveMock.mockResolvedValue({ status: 'saved', stamp: 's' } as never);

      await store().saveWithEncoding(id, 'Shift_JIS');

      const keys = Object.keys(store().fileEncodings);
      expect(keys).toHaveLength(MAX_FILE_ENCODINGS);
      expect(keys).not.toContain('c:\\f0.sql');
      expect(keys[0]).toBe('c:\\f1.sql');
      expect(keys.at(-1)).toBe(KEY_A);
    });

    it('re-remembering an existing path at the limit evicts nothing', async () => {
      const map = fullMap();
      delete map['c:\\f0.sql'];
      useSqlTabStore.setState({ fileEncodings: { [KEY_A]: 'GBK', ...map } });
      const id = putFileTab('f1', { encoding: 'GBK' });
      saveMock.mockResolvedValue({ status: 'saved', stamp: 's' } as never);

      await store().saveTab(id, 'save');

      expect(Object.keys(store().fileEncodings)).toHaveLength(MAX_FILE_ENCODINGS);
      expect(store().fileEncodings['c:\\f1.sql']).toBe('GBK');
      expect(Object.keys(store().fileEncodings).at(-1)).toBe(KEY_A);
    });
  });

  describe('serializeTabs / restoreTabs / reset', () => {
    it('serializeTabs omits fileEncodings when empty and returns a copy when present', () => {
      expect(store().serializeTabs()).not.toHaveProperty('fileEncodings');

      useSqlTabStore.setState({ fileEncodings: { [KEY_A]: 'GBK' } });
      const saved = store().serializeTabs();
      expect(saved.fileEncodings).toEqual({ [KEY_A]: 'GBK' });
      expect(saved.fileEncodings).not.toBe(store().fileEncodings);
    });

    it('restoreTabs loads the map and drops entries with an empty key or value', () => {
      store().restoreTabs({
        sqlTabs: [{ id: 'a', profileId: null, query: '' }],
        activeSqlTab: 'a',
        sqlFileEncodings: { [KEY_A]: 'GBK', '': 'GBK', 'c:\\b.sql': '' },
      } as never);

      expect(store().fileEncodings).toEqual({ [KEY_A]: 'GBK' });
      expect(Object.keys(store().tabList)).toEqual(['a']);
    });

    it('restoreTabs loads the map even when there are no tabs to restore', () => {
      const before = store().tabList;
      store().restoreTabs({ sqlFileEncodings: { [KEY_A]: 'Big5' } } as never);

      expect(store().fileEncodings).toEqual({ [KEY_A]: 'Big5' });
      expect(store().tabList).toBe(before);
    });

    it('restoreTabs without a map clears the previous one', () => {
      useSqlTabStore.setState({ fileEncodings: { [KEY_A]: 'GBK' } });
      store().restoreTabs({} as never);
      expect(store().fileEncodings).toEqual({});
    });

    it('round-trips through serialize and restore', () => {
      useSqlTabStore.setState({ fileEncodings: { [KEY_A]: 'GBK' } });
      const saved = store().serializeTabs();
      store().reset();
      store().restoreTabs({
        sqlTabs: saved.tabs,
        activeSqlTab: saved.activeTab,
        sqlFileEncodings: saved.fileEncodings,
      } as never);
      expect(store().fileEncodings).toEqual({ [KEY_A]: 'GBK' });
    });

    it('reset empties the map', () => {
      useSqlTabStore.setState({ fileEncodings: { [KEY_A]: 'GBK' } });
      store().reset();
      expect(store().fileEncodings).toEqual({});
    });
  });
});
