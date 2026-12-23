import {
  ChooseSqlFiles,
  ChooseSqlSavePath,
  CloseDbTab,
  ReadSqlFile,
  SaveSqlFile,
  StatSqlFiles,
} from '@wails/S3Browser/internal/handlers/dbhandler';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import SqlFileChoiceModal from '@/pages/sql/modals/fileChoice/SqlFileChoiceModal';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { setTableDirty } from '@/pages/sql/utils/dirtyTables';
import type { SqlTabFile } from '@/pages/sql/utils/sqlFile';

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
const ids = () => Object.keys(store().tabList);
const callIPCMock = vi.mocked(callIPC);
const readMock = vi.mocked(ReadSqlFile);
const saveMock = vi.mocked(SaveSqlFile);
const chooseSaveMock = vi.mocked(ChooseSqlSavePath);
const chooseFilesMock = vi.mocked(ChooseSqlFiles);
const statMock = vi.mocked(StatSqlFiles);
const choiceMock = vi.mocked(SqlFileChoiceModal.show);
const confirmMock = vi.mocked(ConfirmModal.show);
const toastMock = vi.mocked(toast.warning);

const A = 'C:\\dir\\a.sql';
const B = 'C:\\dir\\b.sql';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => (resolve = r));
  return { promise, resolve };
};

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

const fileOf = (over: Partial<SqlTabFile> = {}): SqlTabFile => ({
  path: A,
  encoding: 'UTF-8',
  bom: false,
  eol: 'crlf',
  stamp: '1:1',
  dirty: false,
  ...over,
});

/** Thêm trực tiếp một tab file vào store (không qua IPC). */
const putFileTab = (id: string, over: Partial<SqlTabFile> = {}, query = 'SELECT 1') => {
  useSqlTabStore.setState(s => {
    s.tabList[id] = { profileId: null, database: null, file: fileOf(over) };
    s.queryByTab[id] = query;
    s.activeTab = id;
  });
  return id;
};

/** Thêm trực tiếp một tab nháp. */
const putDraft = (id: string, query: string) => {
  useSqlTabStore.setState(s => {
    s.tabList[id] = { profileId: null, database: null };
    s.queryByTab[id] = query;
    s.activeTab = id;
  });
  return id;
};

const closeDbCalls = () => callIPCMock.mock.calls.filter(([fn]) => fn === CloseDbTab);

describe('sqlTabStore file flow', () => {
  beforeEach(() => {
    callIPCMock.mockImplementation((async (fn: (...a: unknown[]) => unknown, args: unknown[]) => fn(...args)) as never);
    store().reset();
    useDbProfileStore.setState({ dbProfiles: {} });
    setTableDirty('tbl', false);
  });

  describe('setQuery on a file tab', () => {
    it('marks the file dirty on the first change and does not touch it again afterwards', () => {
      const id = putFileTab('f1');

      store().setQuery(id, 'SELECT 2');
      const fileAfterFirst = store().tabList[id].file;
      expect(fileAfterFirst?.dirty).toBe(true);

      store().setQuery(id, 'SELECT 3');
      expect(store().tabList[id].file).toBe(fileAfterFirst);
      expect(store().queryByTab[id]).toBe('SELECT 3');
    });

    it('keeps old behaviour: unchanged value, table tab and unknown id leave the state untouched; a draft gets no file', () => {
      const draft = putDraft('d1', 'x');
      const before = store().queryByTab;
      store().setQuery(draft, 'x');
      store().setQuery('nope', 'y');
      expect(store().queryByTab).toBe(before);

      store().openTableTab('p1', null, 'main', 'users');
      const table = store().activeTab;
      const withTable = store().queryByTab;
      store().setQuery(table, 'z');
      expect(store().queryByTab).toBe(withTable);

      store().setQuery(draft, 'changed');
      expect(store().queryByTab[draft]).toBe('changed');
      expect(store().tabList[draft]).toEqual({ profileId: null, database: null });
    });
  });

  describe('openFiles', () => {
    it('opens each path in its own tab without profile, query = content, last tab active', async () => {
      readMock.mockImplementation((async ({ path }: { path: string }) =>
        readOut({ content: `from ${path}`, eol: path === A ? 'lf' : 'weird', bom: path === B, stamp: path })) as never);

      await store().openFiles([A, B]);

      const [, first, second] = ids();
      expect(readMock).toHaveBeenNthCalledWith(1, { path: A });
      expect(readMock).toHaveBeenNthCalledWith(2, { path: B });
      expect(store().tabList[first]).toEqual({
        profileId: null,
        database: null,
        file: { path: A, encoding: 'UTF-8', bom: false, eol: 'lf', stamp: A, dirty: false },
      });
      expect(store().tabList[second].file).toEqual({
        path: B,
        encoding: 'UTF-8',
        bom: true,
        eol: 'crlf',
        stamp: B,
        dirty: false,
      });
      expect(store().queryByTab[first]).toBe(`from ${A}`);
      expect(store().activeTab).toBe(second);
      expect(toastMock).not.toHaveBeenCalled();
    });

    it('only activates a file that is already open (case and slash insensitive) without reading it', async () => {
      readMock.mockResolvedValue(readOut());
      await store().openFiles([A]);
      const opened = store().activeTab;
      store().addTab();
      readMock.mockClear();

      await store().openFiles(['c:/DIR/A.SQL']);

      expect(readMock).not.toHaveBeenCalled();
      expect(store().activeTab).toBe(opened);
      expect(ids()).toHaveLength(3);
    });

    it('does not add a tab when the read fails (null)', async () => {
      readMock.mockResolvedValue(null as never);

      await store().openFiles([A]);

      expect(ids()).toHaveLength(1);
      expect(toastMock).not.toHaveBeenCalled();
    });

    it('warns about malformed bytes with the file name and encoding', async () => {
      readMock.mockResolvedValue(readOut({ malformed: true, encoding: 'Shift_JIS' }));

      await store().openFiles([A]);

      expect(ids()).toHaveLength(2);
      expect(toastMock).toHaveBeenCalledTimes(1);
      expect(toastMock).toHaveBeenCalledWith(expect.stringContaining('a.sql'));
      expect(toastMock).toHaveBeenCalledWith(expect.stringContaining('Shift_JIS'));
    });

    it('refuses to read when 100 SQL tabs are open and reports the number of skipped files', async () => {
      for (let i = 0; i < 99; i++) store().addTab();
      expect(ids()).toHaveLength(100);

      await store().openFiles([A, B]);

      expect(readMock).not.toHaveBeenCalled();
      expect(ids()).toHaveLength(100);
      expect(toastMock).toHaveBeenCalledTimes(1);
      expect(toastMock).toHaveBeenCalledWith('At most 100 SQL tabs can be open. 2 file(s) were not opened.');
    });

    it('addTab at 100 SQL tabs toasts the limit and keeps the tabs and the active tab unchanged', () => {
      for (let i = 0; i < 99; i++) store().addTab();
      const active = store().activeTab;
      expect(ids()).toHaveLength(100);

      store().addTab();

      expect(ids()).toHaveLength(100);
      expect(store().activeTab).toBe(active);
      expect(toastMock).toHaveBeenCalledTimes(1);
      expect(toastMock).toHaveBeenCalledWith('At most 100 SQL tabs can be open. Close a tab to open a new one.');
    });

    it('addTab still works when 100 tabs are open but one of them is a table tab', () => {
      for (let i = 0; i < 98; i++) store().addTab();
      store().openTableTab('p1', null, 'main', 'users');
      expect(ids()).toHaveLength(100);

      store().addTab();

      expect(ids()).toHaveLength(101);
      expect(toastMock).not.toHaveBeenCalled();
    });

    it('does not count table tabs toward the limit', async () => {
      for (let i = 0; i < 98; i++) store().addTab();
      store().openTableTab('p1', null, 'main', 'users');
      expect(ids()).toHaveLength(100);
      readMock.mockResolvedValue(readOut());

      await store().openFiles([A]);

      expect(ids()).toHaveLength(101);
      expect(toastMock).not.toHaveBeenCalled();
    });

    it('does not add a second tab when the same file got opened while it was being read', async () => {
      const gate = deferred<unknown>();
      readMock.mockReturnValue(gate.promise as never);

      const pending = store().openFiles([A]);
      const other = putFileTab('other', { path: 'c:/dir/A.sql' });
      store().addTab();
      gate.resolve(readOut());
      await pending;

      expect(ids().filter(id => store().tabList[id].file)).toEqual([other]);
      expect(store().activeTab).toBe(other);
    });

    it('stops adding when the limit was reached while the file was being read', async () => {
      const gate = deferred<unknown>();
      readMock.mockReturnValue(gate.promise as never);

      const pending = store().openFiles([A]);
      for (let i = 0; i < 99; i++) store().addTab();
      gate.resolve(readOut());
      await pending;

      expect(ids()).toHaveLength(100);
      expect(toastMock).toHaveBeenCalledWith('At most 100 SQL tabs can be open. 1 file(s) were not opened.');
    });
  });

  describe('openFilesDialog', () => {
    it('opens the chosen files', async () => {
      chooseFilesMock.mockResolvedValue([A] as never);
      readMock.mockResolvedValue(readOut());

      await store().openFilesDialog();

      expect(chooseFilesMock).toHaveBeenCalledWith({
        allLabel: 'All query files',
        sqlLabel: 'SQL files',
        mongoLabel: 'MongoDB files',
        redisLabel: 'Redis files',
      });
      expect(readMock).toHaveBeenCalledWith({ path: A });
      expect(ids()).toHaveLength(2);
    });

    it.each([[null], [[]]])('does nothing when the dialog returns %j', async value => {
      chooseFilesMock.mockResolvedValue(value as never);

      await store().openFilesDialog();

      expect(readMock).not.toHaveBeenCalled();
      expect(ids()).toHaveLength(1);
    });

    it('ignores a second call while the first dialog is still open, then works again', async () => {
      const gate = deferred<string[] | null>();
      chooseFilesMock.mockReturnValue(gate.promise as never);

      const first = store().openFilesDialog();
      await store().openFilesDialog();
      expect(chooseFilesMock).toHaveBeenCalledTimes(1);

      gate.resolve(null);
      await first;
      chooseFilesMock.mockResolvedValue(null as never);
      await store().openFilesDialog();
      expect(chooseFilesMock).toHaveBeenCalledTimes(2);
    });

    it('releases the dialog guard when opening throws', async () => {
      chooseFilesMock.mockRejectedValueOnce(new Error('boom'));
      await expect(store().openFilesDialog()).rejects.toThrow('boom');

      chooseFilesMock.mockResolvedValue(null as never);
      await store().openFilesDialog();
      expect(chooseFilesMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('saveTab', () => {
    it('saves a file tab to its path with the expected stamp, keeping encoding, BOM and EOL', async () => {
      const id = putFileTab(
        'f1',
        { encoding: 'Shift_JIS', bom: true, eol: 'lf', stamp: '9:9', dirty: true },
        'new text'
      );
      saveMock.mockResolvedValue({ status: 'saved', stamp: '10:10' } as never);

      await expect(store().saveTab(id, 'save')).resolves.toBe(true);

      expect(saveMock).toHaveBeenCalledWith({
        path: A,
        content: 'new text',
        encoding: 'Shift_JIS',
        bom: true,
        eol: 'lf',
        expectedStamp: '9:9',
        force: false,
      });
      expect(chooseSaveMock).not.toHaveBeenCalled();
      expect(store().tabList[id].file).toEqual({
        path: A,
        encoding: 'Shift_JIS',
        bom: true,
        eol: 'lf',
        stamp: '10:10',
        dirty: false,
      });
      expect(toastMock).not.toHaveBeenCalled();
    });

    it('keeps the tab dirty when text was typed while saving', async () => {
      const id = putFileTab('f1', { dirty: true }, 'v1');
      saveMock.mockImplementation((async () => {
        store().setQuery(id, 'v2');
        return { status: 'saved', stamp: '2:2' };
      }) as never);

      await expect(store().saveTab(id, 'save')).resolves.toBe(true);

      expect(store().tabList[id].file).toMatchObject({ stamp: '2:2', dirty: true });
    });

    it('stores an empty stamp when the backend sends none', async () => {
      const id = putFileTab('f1');
      saveMock.mockResolvedValue({ status: 'saved' } as never);

      await store().saveTab(id, 'save');

      expect(store().tabList[id].file?.stamp).toBe('');
    });

    it('asks for a path for a draft (query.sql, forced, UTF-8, CRLF, no BOM) and attaches the file afterwards', async () => {
      const id = putDraft('d1', 'SELECT 1');
      chooseSaveMock.mockResolvedValue('C:\\out\\q.sql' as never);
      saveMock.mockResolvedValue({ status: 'saved', stamp: '3:3' } as never);

      await expect(store().saveTab(id, 'save')).resolves.toBe(true);

      expect(chooseSaveMock).toHaveBeenCalledWith({ fileName: 'query.sql', group: 'sql', filterLabel: 'SQL files' });
      expect(saveMock).toHaveBeenCalledWith({
        path: 'C:\\out\\q.sql',
        content: 'SELECT 1',
        encoding: 'UTF-8',
        bom: false,
        eol: 'crlf',
        force: true,
      });
      expect(store().tabList[id].file).toEqual({
        path: 'C:\\out\\q.sql',
        encoding: 'UTF-8',
        bom: false,
        eol: 'crlf',
        stamp: '3:3',
        dirty: false,
      });
    });

    it.each([
      ['mongodb', 'query.js', 'MongoDB files'],
      ['redis', 'query.redis', 'Redis files'],
      ['postgres', 'query.sql', 'SQL files'],
    ])('asks for a %s draft with name %s and filter %s', async (provider, fileName, filterLabel) => {
      useDbProfileStore.setState({ dbProfiles: { p1: { provider } } as never });
      useSqlTabStore.setState(s => {
        s.tabList.d1 = { profileId: 'p1', database: null };
        s.queryByTab.d1 = 'x';
        s.activeTab = 'd1';
      });
      chooseSaveMock.mockResolvedValue(null as never);

      await store().saveTab('d1', 'save');

      expect(chooseSaveMock).toHaveBeenCalledWith({
        fileName,
        group: provider === 'postgres' ? 'sql' : provider,
        filterLabel,
      });
    });

    it('uses the sql group for a draft whose profile no longer exists', async () => {
      useDbProfileStore.setState({ dbProfiles: {} });
      useSqlTabStore.setState(s => {
        s.tabList.d1 = { profileId: 'gone', database: null };
        s.queryByTab.d1 = 'x';
        s.activeTab = 'd1';
      });
      chooseSaveMock.mockResolvedValue(null as never);

      await store().saveTab('d1', 'save');

      expect(chooseSaveMock).toHaveBeenCalledWith({ fileName: 'query.sql', group: 'sql', filterLabel: 'SQL files' });
    });

    it('Save as on a file tab of a mongodb profile keeps its file name but uses the mongodb group', async () => {
      useDbProfileStore.setState({ dbProfiles: { p1: { provider: 'mongodb' } } as never });
      putFileTab('f1');
      useSqlTabStore.setState(s => {
        s.tabList.f1.profileId = 'p1';
      });
      chooseSaveMock.mockResolvedValue(null as never);

      await store().saveTab('f1', 'saveAs');

      expect(chooseSaveMock).toHaveBeenCalledWith({
        fileName: 'a.sql',
        group: 'mongodb',
        filterLabel: 'MongoDB files',
      });
    });

    it('Save as on a file tab suggests the current file name and forces the write', async () => {
      const id = putFileTab('f1', { stamp: '1:1' });
      chooseSaveMock.mockResolvedValue('C:\\other\\copy.sql' as never);
      saveMock.mockResolvedValue({ status: 'saved', stamp: '4:4' } as never);

      await store().saveTab(id, 'saveAs');

      expect(chooseSaveMock).toHaveBeenCalledWith({ fileName: 'a.sql', group: 'sql', filterLabel: 'SQL files' });
      expect(saveMock).toHaveBeenCalledWith(expect.objectContaining({ path: 'C:\\other\\copy.sql', force: true }));
      expect(saveMock.mock.calls[0][0]).not.toHaveProperty('expectedStamp');
      expect(store().tabList[id].file?.path).toBe('C:\\other\\copy.sql');
    });

    it.each([[null], ['']])('returns false without writing when the save dialog returns %j', async value => {
      const id = putDraft('d1', 'x');
      chooseSaveMock.mockResolvedValue(value as never);

      await expect(store().saveTab(id, 'save')).resolves.toBe(false);

      expect(saveMock).not.toHaveBeenCalled();
    });

    it('returns false when SaveSqlFile fails (null)', async () => {
      const id = putFileTab('f1');
      saveMock.mockResolvedValue(null as never);

      await expect(store().saveTab(id, 'save')).resolves.toBe(false);
    });

    it('returns false for an unknown status', async () => {
      const id = putFileTab('f1');
      saveMock.mockResolvedValue({ status: 'weird' } as never);

      await expect(store().saveTab(id, 'save')).resolves.toBe(false);
      expect(store().tabList[id].file?.stamp).toBe('1:1');
    });

    it('returns false for an unknown tab and for a table tab', async () => {
      store().openTableTab('p1', null, 'main', 'users');

      await expect(store().saveTab('nope', 'save')).resolves.toBe(false);
      await expect(store().saveTab(store().activeTab, 'save')).resolves.toBe(false);
      expect(saveMock).not.toHaveBeenCalled();
      expect(chooseSaveMock).not.toHaveBeenCalled();
    });

    it('rejects a second save while the first is running, and allows one afterwards', async () => {
      const id = putFileTab('f1');
      const gate = deferred<unknown>();
      saveMock.mockReturnValueOnce(gate.promise as never);

      const first = store().saveTab(id, 'save');
      await expect(store().saveTab(id, 'save')).resolves.toBe(false);
      expect(saveMock).toHaveBeenCalledTimes(1);

      gate.resolve({ status: 'saved', stamp: '5:5' });
      await expect(first).resolves.toBe(true);

      saveMock.mockResolvedValue({ status: 'saved', stamp: '6:6' } as never);
      await expect(store().saveTab(id, 'save')).resolves.toBe(true);
      expect(saveMock).toHaveBeenCalledTimes(2);
    });

    it('releases the busy flag when the save throws', async () => {
      const id = putFileTab('f1');
      saveMock.mockRejectedValueOnce(new Error('boom'));
      await expect(store().saveTab(id, 'save')).rejects.toThrow('boom');

      saveMock.mockResolvedValue({ status: 'saved', stamp: '7:7' } as never);
      await expect(store().saveTab(id, 'save')).resolves.toBe(true);
    });

    it('does not recreate a tab that was closed while saving', async () => {
      const id = putFileTab('f1');
      store().addTab();
      saveMock.mockImplementation((async () => {
        store().closeTab(id);
        return { status: 'saved', stamp: '8:8' };
      }) as never);

      await expect(store().saveTab(id, 'save')).resolves.toBe(true);

      expect(store().tabList[id]).toBeUndefined();
      expect(ids()).toHaveLength(2);
    });

    describe('conflict', () => {
      it('modified: offers Overwrite / Save as and force-writes on primary', async () => {
        const id = putFileTab('f1', { dirty: true });
        saveMock
          .mockResolvedValueOnce({ status: 'conflict', reason: 'modified' } as never)
          .mockResolvedValueOnce({ status: 'saved', stamp: '9:9' } as never);
        choiceMock.mockResolvedValue('primary' as never);

        await expect(store().saveTab(id, 'save')).resolves.toBe(true);

        expect(choiceMock).toHaveBeenCalledWith({
          message: expect.stringContaining('a.sql was changed by another program'),
          primaryLabel: 'Overwrite',
          secondaryLabel: 'Save as',
          secondaryColor: 'green',
        });
        expect(saveMock).toHaveBeenCalledTimes(2);
        expect(saveMock.mock.calls[1][0]).toEqual({ ...saveMock.mock.calls[0][0], force: true });
        expect(store().tabList[id].file).toMatchObject({ stamp: '9:9', dirty: false });
      });

      it('deleted: offers Save to same path / Save as', async () => {
        const id = putFileTab('f1');
        saveMock
          .mockResolvedValueOnce({ status: 'conflict', reason: 'deleted' } as never)
          .mockResolvedValueOnce({ status: 'saved', stamp: '9:9' } as never);
        choiceMock.mockResolvedValue('primary' as never);

        await store().saveTab(id, 'save');

        expect(choiceMock).toHaveBeenCalledWith({
          message: expect.stringContaining('a.sql was deleted or moved'),
          primaryLabel: 'Save to same path',
          secondaryLabel: 'Save as',
          secondaryColor: 'green',
        });
      });

      it('secondary: shows the save dialog and saves to the chosen path', async () => {
        const id = putFileTab('f1');
        saveMock
          .mockResolvedValueOnce({ status: 'conflict', reason: 'modified' } as never)
          .mockResolvedValueOnce({ status: 'saved', stamp: '9:9' } as never);
        choiceMock.mockResolvedValue('secondary' as never);
        chooseSaveMock.mockResolvedValue(B as never);

        await expect(store().saveTab(id, 'save')).resolves.toBe(true);

        expect(chooseSaveMock).toHaveBeenCalledWith({ fileName: 'a.sql', group: 'sql', filterLabel: 'SQL files' });
        expect(saveMock.mock.calls[1][0]).toMatchObject({ path: B, force: true });
        expect(store().tabList[id].file?.path).toBe(B);
      });

      it('cancel: returns false and writes nothing more', async () => {
        const id = putFileTab('f1', { dirty: true });
        saveMock.mockResolvedValue({ status: 'conflict', reason: 'modified' } as never);
        choiceMock.mockResolvedValue('cancel' as never);

        await expect(store().saveTab(id, 'save')).resolves.toBe(false);

        expect(saveMock).toHaveBeenCalledTimes(1);
        expect(store().tabList[id].file?.dirty).toBe(true);
      });

      it('returns false when the forced write fails (null)', async () => {
        const id = putFileTab('f1');
        saveMock
          .mockResolvedValueOnce({ status: 'conflict', reason: 'modified' } as never)
          .mockResolvedValueOnce(null as never);
        choiceMock.mockResolvedValue('primary' as never);

        await expect(store().saveTab(id, 'save')).resolves.toBe(false);
      });

      it('secondary after the tab was closed in the meantime returns false', async () => {
        const id = putFileTab('f1');
        store().addTab();
        saveMock.mockResolvedValue({ status: 'conflict', reason: 'modified' } as never);
        choiceMock.mockImplementation((async () => {
          store().closeTab(id);
          return 'secondary';
        }) as never);

        await expect(store().saveTab(id, 'save')).resolves.toBe(false);

        expect(chooseSaveMock).not.toHaveBeenCalled();
      });

      it.each(['modified', 'deleted'])('SP-22 F7: %s offers Save as with a green secondary button', async reason => {
        const id = putFileTab('f1', { dirty: true });
        saveMock.mockResolvedValueOnce({ status: 'conflict', reason } as never);
        choiceMock.mockResolvedValue('cancel' as never);

        await store().saveTab(id, 'save');

        expect(choiceMock).toHaveBeenCalledWith(
          expect.objectContaining({ secondaryLabel: 'Save as', secondaryColor: 'green' })
        );
      });
    });

    describe('unmappable', () => {
      const unmappable = { status: 'unmappable', char: '😀', line: 3 } as never;

      it('asks C000017 with char, line and encoding; OK saves as UTF-8 without BOM via the save dialog', async () => {
        const id = putFileTab('f1', { encoding: 'Shift_JIS', bom: true, dirty: true }, 'a 😀');
        saveMock.mockResolvedValueOnce(unmappable).mockResolvedValueOnce({ status: 'saved', stamp: '3:3' } as never);
        confirmMock.mockResolvedValue(true as never);
        chooseSaveMock.mockResolvedValue(B as never);

        await expect(store().saveTab(id, 'save')).resolves.toBe(true);

        expect(confirmMock).toHaveBeenCalledWith({
          type: 'warning',
          confirmCode: 'C000017',
          params: { char: '😀', line: 3, encoding: 'Shift_JIS' },
        });
        expect(saveMock.mock.calls[1][0]).toMatchObject({ path: B, encoding: 'UTF-8', bom: false, force: true });
        expect(store().tabList[id].file).toMatchObject({ path: B, encoding: 'UTF-8', bom: false });
      });

      it('declining returns false and leaves the file state untouched', async () => {
        const id = putFileTab('f1', { encoding: 'Shift_JIS', dirty: true });
        saveMock.mockResolvedValue(unmappable);
        confirmMock.mockResolvedValue(false as never);

        await expect(store().saveTab(id, 'save')).resolves.toBe(false);

        expect(chooseSaveMock).not.toHaveBeenCalled();
        expect(saveMock).toHaveBeenCalledTimes(1);
        expect(store().tabList[id].file).toMatchObject({ encoding: 'Shift_JIS', dirty: true });
      });
    });
  });

  describe('saveWithEncoding', () => {
    it('file tab: overwrites the same path with the expected stamp and the new encoding, then updates file.encoding', async () => {
      const id = putFileTab('f1', { encoding: 'UTF-8', bom: false, eol: 'lf', stamp: '9:9', dirty: true }, 'txt');
      saveMock.mockResolvedValue({ status: 'saved', stamp: '10:10' } as never);

      await expect(store().saveWithEncoding(id, 'Shift_JIS')).resolves.toBe(true);

      expect(saveMock).toHaveBeenCalledWith({
        path: A,
        content: 'txt',
        encoding: 'Shift_JIS',
        bom: false,
        eol: 'lf',
        expectedStamp: '9:9',
        force: false,
      });
      expect(chooseSaveMock).not.toHaveBeenCalled();
      expect(store().tabList[id].file).toEqual({
        path: A,
        encoding: 'Shift_JIS',
        bom: false,
        eol: 'lf',
        stamp: '10:10',
        dirty: false,
      });
    });

    it('draft: asks for a path first, then saves with the chosen encoding', async () => {
      const id = putDraft('d1', 'select 1');
      chooseSaveMock.mockResolvedValue(B as never);
      saveMock.mockResolvedValue({ status: 'saved', stamp: '5:5' } as never);

      await expect(store().saveWithEncoding(id, 'GBK')).resolves.toBe(true);

      expect(chooseSaveMock).toHaveBeenCalledWith({ fileName: 'query.sql', group: 'sql', filterLabel: 'SQL files' });
      expect(saveMock).toHaveBeenCalledWith({
        path: B,
        content: 'select 1',
        encoding: 'GBK',
        bom: false,
        eol: 'crlf',
        force: true,
      });
      expect(store().tabList[id].file).toMatchObject({ path: B, encoding: 'GBK', bom: false });
    });

    it('draft: cancelling the dialog returns false and writes nothing', async () => {
      const id = putDraft('d1', 'x');
      chooseSaveMock.mockResolvedValue(null as never);

      await expect(store().saveWithEncoding(id, 'GBK')).resolves.toBe(false);

      expect(saveMock).not.toHaveBeenCalled();
      expect(store().tabList[id].file).toBeUndefined();
    });

    it.each([
      ['UTF-16LE', true],
      ['UTF-16BE', true],
      ['Shift_JIS', false],
      ['UTF-8', false],
    ])('%s writes with bom=%s', async (encoding, bom) => {
      const id = putFileTab('f1', { bom: !bom });
      saveMock.mockResolvedValue({ status: 'saved', stamp: '2:2' } as never);

      await store().saveWithEncoding(id, encoding);

      expect(saveMock.mock.calls[0][0]).toMatchObject({ encoding, bom });
      expect(store().tabList[id].file).toMatchObject({ encoding, bom });
    });

    it('returns false without IPC for a missing tab and a table tab', async () => {
      await expect(store().saveWithEncoding('nope', 'GBK')).resolves.toBe(false);

      store().openTableTab('p1', null, 'main', 'users');
      await expect(store().saveWithEncoding(store().activeTab, 'GBK')).resolves.toBe(false);

      expect(saveMock).not.toHaveBeenCalled();
      expect(chooseSaveMock).not.toHaveBeenCalled();
    });

    it('rejects a call while the tab is busy and allows one afterwards', async () => {
      const id = putFileTab('f1');
      const gate = deferred<unknown>();
      saveMock.mockReturnValueOnce(gate.promise as never);
      const first = store().saveWithEncoding(id, 'GBK');

      await expect(store().saveWithEncoding(id, 'Big5')).resolves.toBe(false);
      expect(saveMock).toHaveBeenCalledTimes(1);

      gate.resolve({ status: 'saved', stamp: '1:1' });
      await expect(first).resolves.toBe(true);
      saveMock.mockResolvedValue({ status: 'saved', stamp: '2:2' } as never);
      await expect(store().saveWithEncoding(id, 'Big5')).resolves.toBe(true);
    });

    it('releases the busy flag when the save throws', async () => {
      const id = putFileTab('f1');
      saveMock.mockRejectedValueOnce(new Error('boom'));
      await expect(store().saveWithEncoding(id, 'GBK')).rejects.toThrow('boom');

      saveMock.mockResolvedValue({ status: 'saved', stamp: '3:3' } as never);
      await expect(store().saveWithEncoding(id, 'GBK')).resolves.toBe(true);
    });

    it('conflict: primary force-writes with the new encoding', async () => {
      const id = putFileTab('f1', { dirty: true });
      saveMock
        .mockResolvedValueOnce({ status: 'conflict', reason: 'modified' } as never)
        .mockResolvedValueOnce({ status: 'saved', stamp: '9:9' } as never);
      choiceMock.mockResolvedValue('primary' as never);

      await expect(store().saveWithEncoding(id, 'UTF-16LE')).resolves.toBe(true);

      expect(saveMock.mock.calls[1][0]).toMatchObject({ path: A, encoding: 'UTF-16LE', bom: true, force: true });
      expect(store().tabList[id].file).toMatchObject({ encoding: 'UTF-16LE', bom: true, stamp: '9:9' });
    });

    it('conflict: secondary opens Save as and keeps the chosen encoding', async () => {
      const id = putFileTab('f1');
      saveMock
        .mockResolvedValueOnce({ status: 'conflict', reason: 'modified' } as never)
        .mockResolvedValueOnce({ status: 'saved', stamp: '9:9' } as never);
      choiceMock.mockResolvedValue('secondary' as never);
      chooseSaveMock.mockResolvedValue(B as never);

      await expect(store().saveWithEncoding(id, 'GBK')).resolves.toBe(true);

      expect(saveMock.mock.calls[1][0]).toMatchObject({ path: B, encoding: 'GBK', force: true });
    });

    it('unmappable: confirm OK opens Save as with UTF-8, no BOM', async () => {
      const id = putFileTab('f1', { dirty: true }, 'a x');
      saveMock
        .mockResolvedValueOnce({ status: 'unmappable', char: 'x', line: 1 } as never)
        .mockResolvedValueOnce({ status: 'saved', stamp: '3:3' } as never);
      confirmMock.mockResolvedValue(true as never);
      chooseSaveMock.mockResolvedValue(B as never);

      await expect(store().saveWithEncoding(id, 'Shift_JIS')).resolves.toBe(true);

      expect(confirmMock).toHaveBeenCalledWith(
        expect.objectContaining({ params: { char: 'x', line: 1, encoding: 'Shift_JIS' } })
      );
      expect(chooseSaveMock).toHaveBeenCalledTimes(1);
      expect(saveMock.mock.calls[1][0]).toMatchObject({ path: B, encoding: 'UTF-8', bom: false, force: true });
    });

    it('unmappable: declining returns false and keeps the file state', async () => {
      const id = putFileTab('f1', { dirty: true });
      saveMock.mockResolvedValue({ status: 'unmappable', char: 'x', line: 1 } as never);
      confirmMock.mockResolvedValue(false as never);

      await expect(store().saveWithEncoding(id, 'Shift_JIS')).resolves.toBe(false);

      expect(chooseSaveMock).not.toHaveBeenCalled();
      expect(store().tabList[id].file).toMatchObject({ encoding: 'UTF-8', dirty: true });
    });
  });

  describe('saveTab regression after the override change', () => {
    it("'save' on a draft still opens the dialog and 'saveAs' on a file tab still forces a new path", async () => {
      const d = putDraft('d1', 'q');
      chooseSaveMock.mockResolvedValue(B as never);
      saveMock.mockResolvedValue({ status: 'saved', stamp: '1:1' } as never);
      await expect(store().saveTab(d, 'save')).resolves.toBe(true);
      expect(saveMock.mock.calls[0][0]).toMatchObject({ path: B, force: true });

      const f = putFileTab('f1');
      chooseSaveMock.mockResolvedValue('C:\\dir\\c.sql' as never);
      await expect(store().saveTab(f, 'saveAs')).resolves.toBe(true);
      expect(saveMock.mock.calls[1][0]).toMatchObject({ path: 'C:\\dir\\c.sql', force: true });
      expect(saveMock.mock.calls[1][0]).not.toHaveProperty('expectedStamp');
    });
  });

  describe('reopenTab', () => {
    it('returns null for a draft, an unknown tab and a tab that is busy saving', async () => {
      const draft = putDraft('d1', 'x');
      const file = putFileTab('f1');
      const gate = deferred<unknown>();
      saveMock.mockReturnValueOnce(gate.promise as never);
      const saving = store().saveTab(file, 'save');

      await expect(store().reopenTab(draft, 'Big5')).resolves.toBeNull();
      await expect(store().reopenTab('nope', 'Big5')).resolves.toBeNull();
      await expect(store().reopenTab(file, 'Big5')).resolves.toBeNull();
      expect(readMock).not.toHaveBeenCalled();

      gate.resolve({ status: 'saved', stamp: '1:2' });
      await saving;
    });

    it('re-reads a clean file with the encoding, replaces query and file info and returns the content', async () => {
      const id = putFileTab('f1', { stamp: 'old' }, 'old text');
      readMock.mockResolvedValue(
        readOut({ content: 'new text', encoding: 'Big5', bom: true, eol: 'lf', stamp: 'new' })
      );

      await expect(store().reopenTab(id, 'Big5')).resolves.toBe('new text');

      expect(confirmMock).not.toHaveBeenCalled();
      expect(readMock).toHaveBeenCalledWith({ path: A, encoding: 'Big5' });
      expect(store().queryByTab[id]).toBe('new text');
      expect(store().tabList[id].file).toEqual({
        path: A,
        encoding: 'Big5',
        bom: true,
        eol: 'lf',
        stamp: 'new',
        dirty: false,
      });
    });

    it('maps an unknown eol to crlf and warns when the content is malformed', async () => {
      const id = putFileTab('f1');
      readMock.mockResolvedValue(readOut({ eol: 'cr', malformed: true, encoding: 'GBK' }));

      await store().reopenTab(id, 'GBK');

      expect(store().tabList[id].file?.eol).toBe('crlf');
      expect(toastMock).toHaveBeenCalledWith(expect.stringContaining('GBK'));
    });

    it('asks C000016 for a dirty file and does not read when declined', async () => {
      const id = putFileTab('f1', { dirty: true });
      confirmMock.mockResolvedValue(false as never);

      await expect(store().reopenTab(id, 'EUC-JP')).resolves.toBeNull();

      expect(confirmMock).toHaveBeenCalledWith({
        type: 'warning',
        confirmCode: 'C000016',
        params: { name: 'a.sql', encoding: 'EUC-JP' },
      });
      expect(readMock).not.toHaveBeenCalled();
    });

    it('reads after the user agrees to discard changes and clears dirty', async () => {
      const id = putFileTab('f1', { dirty: true });
      confirmMock.mockResolvedValue(true as never);
      readMock.mockResolvedValue(readOut({ content: 'disk' }));

      await expect(store().reopenTab(id, 'EUC-JP')).resolves.toBe('disk');

      expect(store().tabList[id].file?.dirty).toBe(false);
      expect(store().queryByTab[id]).toBe('disk');
    });

    it('keeps everything when the read fails (null)', async () => {
      const id = putFileTab('f1', {}, 'keep');
      readMock.mockResolvedValue(null as never);

      await expect(store().reopenTab(id, 'GBK')).resolves.toBeNull();

      expect(store().queryByTab[id]).toBe('keep');
      expect(store().tabList[id].file?.encoding).toBe('UTF-8');
    });

    it('returns null when the tab was closed while reading', async () => {
      const closed = putFileTab('f1');
      store().addTab();
      readMock.mockImplementation((async () => {
        store().closeTab(closed);
        return readOut({ content: 'late' });
      }) as never);

      await expect(store().reopenTab(closed, 'GBK')).resolves.toBeNull();

      expect(store().tabList[closed]).toBeUndefined();
    });

    it('returns null when the tab switched to another file while reading', async () => {
      const switched = putFileTab('f2');
      readMock.mockImplementation((async () => {
        useSqlTabStore.setState(s => {
          s.tabList[switched].file = fileOf({ path: B });
        });
        return readOut({ content: 'late' });
      }) as never);

      await expect(store().reopenTab(switched, 'GBK')).resolves.toBeNull();

      expect(store().queryByTab[switched]).toBe('SELECT 1');
    });

    it('blocks a save while reading and releases the tab afterwards', async () => {
      const id = putFileTab('f1');
      const gate = deferred<unknown>();
      readMock.mockReturnValueOnce(gate.promise as never);

      const pending = store().reopenTab(id, 'GBK');
      await expect(store().saveTab(id, 'save')).resolves.toBe(false);
      gate.resolve(readOut());
      await pending;

      saveMock.mockResolvedValue({ status: 'saved', stamp: '1:3' } as never);
      await expect(store().saveTab(id, 'save')).resolves.toBe(true);
    });
  });

  describe('checkMissingFiles', () => {
    it('does not call IPC when no tab has a file', async () => {
      await store().checkMissingFiles();

      expect(statMock).not.toHaveBeenCalled();
      expect(toastMock).not.toHaveBeenCalled();
    });

    it('lists at most 5 names then an ellipsis when 7 files are missing', async () => {
      const paths = Array.from({ length: 7 }, (_, i) => `C:\\d\\f${i + 1}.sql`);
      paths.forEach((path, i) => putFileTab(`f${i}`, { path }));
      statMock.mockResolvedValue({ files: paths.map(path => ({ path, exists: false })) } as never);

      await store().checkMissingFiles();

      expect(callIPCMock).toHaveBeenCalledWith(StatSqlFiles, [{ paths }], { showMessage: false });
      expect(toastMock).toHaveBeenCalledWith(
        '7 file(s) no longer exist. Their tabs keep the last content: f1.sql, f2.sql, f3.sql, f4.sql, f5.sql, …'
      );
    });

    it('lists every name without an ellipsis for 2 missing files and ignores existing ones', async () => {
      putFileTab('f1', { path: 'C:\\d\\x.sql' });
      putFileTab('f2', { path: 'C:\\d\\y.sql' });
      putFileTab('f3', { path: 'C:\\d\\z.sql' });
      statMock.mockResolvedValue({
        files: [
          { path: 'C:\\d\\x.sql', exists: false },
          { path: 'C:\\d\\y.sql', exists: true },
          { path: 'C:\\d\\z.sql', exists: false },
        ],
      } as never);

      await store().checkMissingFiles();

      expect(toastMock).toHaveBeenCalledWith(
        '2 file(s) no longer exist. Their tabs keep the last content: x.sql, z.sql'
      );
    });

    it('keeps the tabs and stays silent when all files exist', async () => {
      const id = putFileTab('f1');
      statMock.mockResolvedValue({ files: [{ path: A, exists: true }] } as never);

      await store().checkMissingFiles();

      expect(toastMock).not.toHaveBeenCalled();
      expect(store().tabList[id].file?.path).toBe(A);
    });

    it('stays silent when the IPC call fails (null)', async () => {
      putFileTab('f1');
      statMock.mockResolvedValue(null as never);

      await store().checkMissingFiles();

      expect(toastMock).not.toHaveBeenCalled();
    });
  });

  describe('closeTab with unsaved content', () => {
    it('asks for a draft with text using the default name, and keeps the tab until answered', async () => {
      const gate = deferred<string>();
      choiceMock.mockReturnValue(gate.promise as never);
      const id = putDraft('d1', 'SELECT 1');

      store().closeTab(id);

      expect(choiceMock).toHaveBeenCalledWith({
        message: 'Do you want to save the changes to New query before closing?',
        primaryLabel: 'Save',
        secondaryLabel: "Don't save",
      });
      expect(ids()).toContain(id);
      expect(closeDbCalls()).toHaveLength(0);

      gate.resolve('cancel');
      await vi.waitFor(() => expect(choiceMock).toHaveBeenCalledTimes(1));
      expect(ids()).toContain(id);
    });

    it('uses the file name for a dirty file tab', async () => {
      choiceMock.mockResolvedValue('cancel' as never);
      const id = putFileTab('f1', { dirty: true });

      store().closeTab(id);

      expect(choiceMock).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Do you want to save the changes to a.sql before closing?' })
      );
      await vi.waitFor(() => expect(choiceMock).toHaveBeenCalled());
      expect(ids()).toContain(id);
      expect(closeDbCalls()).toHaveLength(0);
    });

    it('closes a clean file tab at once without asking', () => {
      store().addTab();
      const id = putFileTab('f1', { dirty: false }, 'text on disk');

      store().closeTab(id);

      expect(choiceMock).not.toHaveBeenCalled();
      expect(ids()).not.toContain(id);
    });

    it('primary on a file tab saves in place, then closes and tells the backend once', async () => {
      store().addTab();
      const id = putFileTab('f1', { dirty: true, stamp: 's' });
      choiceMock.mockResolvedValue('primary' as never);
      saveMock.mockResolvedValue({ status: 'saved', stamp: 't' } as never);

      store().closeTab(id);
      await vi.waitFor(() => expect(ids()).not.toContain(id));

      expect(saveMock).toHaveBeenCalledWith(expect.objectContaining({ path: A, expectedStamp: 's', force: false }));
      expect(chooseSaveMock).not.toHaveBeenCalled();
      expect(closeDbCalls()).toEqual([[CloseDbTab, [{ tabId: id }]]]);
    });

    it('primary on a draft goes through Save as and closes once it is saved', async () => {
      store().addTab();
      const id = putDraft('d1', 'SELECT 1');
      choiceMock.mockResolvedValue('primary' as never);
      chooseSaveMock.mockResolvedValue(B as never);
      saveMock.mockResolvedValue({ status: 'saved', stamp: 't' } as never);

      store().closeTab(id);
      await vi.waitFor(() => expect(ids()).not.toContain(id));

      expect(chooseSaveMock).toHaveBeenCalledWith({ fileName: 'query.sql', group: 'sql', filterLabel: 'SQL files' });
    });

    it('primary keeps the tab when the save is cancelled or fails', async () => {
      store().addTab();
      const id = putDraft('d1', 'SELECT 1');
      choiceMock.mockResolvedValue('primary' as never);
      chooseSaveMock.mockResolvedValue(null as never);

      store().closeTab(id);
      await vi.waitFor(() => expect(chooseSaveMock).toHaveBeenCalled());
      await Promise.resolve();

      expect(ids()).toContain(id);
      expect(closeDbCalls()).toHaveLength(0);
    });

    it('primary does nothing more when the tab vanished while the modal was open', async () => {
      const keep = store().activeTab;
      const id = putDraft('d1', 'SELECT 1');
      choiceMock.mockImplementation((async () => {
        useSqlTabStore.setState(s => {
          delete s.tabList[id];
          delete s.queryByTab[id];
          s.activeTab = keep;
        });
        return 'primary';
      }) as never);

      store().closeTab(id);
      await vi.waitFor(() => expect(choiceMock).toHaveBeenCalled());
      await Promise.resolve();

      expect(saveMock).not.toHaveBeenCalled();
      expect(chooseSaveMock).not.toHaveBeenCalled();
    });

    it('secondary discards: closes the tab and tells the backend once', async () => {
      const first = store().activeTab;
      const id = putDraft('d1', 'SELECT 1');
      choiceMock.mockResolvedValue('secondary' as never);

      store().closeTab(id);
      await vi.waitFor(() => expect(ids()).not.toContain(id));

      expect(closeDbCalls()).toEqual([[CloseDbTab, [{ tabId: id }]]]);
      expect(store().activeTab).toBe(first);
      expect(saveMock).not.toHaveBeenCalled();
    });
  });

  describe('closeTab regression (old behaviour)', () => {
    it.each([[''], ['  \n']])('closes an empty or whitespace draft (%j) synchronously without asking', query => {
      const first = store().activeTab;
      const id = putDraft('d1', query);

      store().closeTab(id);

      expect(ids()).toEqual([first]);
      expect(store().activeTab).toBe(first);
      expect(choiceMock).not.toHaveBeenCalled();
      expect(confirmMock).not.toHaveBeenCalled();
      expect(closeDbCalls()).toEqual([[CloseDbTab, [{ tabId: id }]]]);
    });

    it('a dirty table tab still asks C000012 and never opens the file choice modal', async () => {
      store().openTableTab('p1', null, 'main', 'users');
      const table = store().activeTab;
      setTableDirty(table, true);
      confirmMock.mockResolvedValueOnce(false as never).mockResolvedValueOnce(true as never);

      store().closeTab(table);
      await vi.waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
      expect(confirmMock).toHaveBeenCalledWith({ type: 'warning', confirmCode: 'C000012', params: { table: 'users' } });
      expect(ids()).toContain(table);

      store().closeTab(table);
      await vi.waitFor(() => expect(ids()).not.toContain(table));
      expect(choiceMock).not.toHaveBeenCalled();
      setTableDirty(table, false);
    });

    it('a clean table tab closes synchronously without modals', () => {
      store().openTableTab('p1', null, 'main', 'users');
      const table = store().activeTab;

      store().closeTab(table);

      expect(ids()).not.toContain(table);
      expect(choiceMock).not.toHaveBeenCalled();
      expect(confirmMock).not.toHaveBeenCalled();
    });

    it('never closes the last tab, whatever it contains, and ignores unknown ids', () => {
      const only = ids()[0];
      store().setQuery(only, 'SELECT 1');
      store().closeTab(only);
      store().closeTab('nope');
      expect(ids()).toEqual([only]);

      store().reset();
      const file = ids()[0];
      useSqlTabStore.setState(s => {
        s.tabList[file].file = fileOf({ dirty: true });
      });
      store().closeTab(file);
      store().closeTab('nope');

      expect(ids()).toEqual([file]);
      expect(choiceMock).not.toHaveBeenCalled();
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('closeProfileTables never asks and keeps SQL draft and file tabs with their content', () => {
      const draft = putDraft('d1', 'SELECT 1');
      useSqlTabStore.setState(s => {
        s.tabList[draft].profileId = 'p1';
      });
      const file = putFileTab('f1', { dirty: true }, 'dirty text');
      store().openTableTab('p1', 'a', 'public', 't1');
      store().openTableTab('p1', 'b', 'public', 't2');
      const [tableA, tableB] = ids().slice(-2);

      store().closeProfileTables('p1', 'a');
      expect(ids()).not.toContain(tableA);
      expect(ids()).toContain(tableB);

      store().closeProfileTables('p1');
      expect(ids()).not.toContain(tableB);
      expect(store().queryByTab[draft]).toBe('SELECT 1');
      expect(store().queryByTab[file]).toBe('dirty text');
      expect(store().tabList[file].file).toEqual(fileOf({ dirty: true }));
      expect(choiceMock).not.toHaveBeenCalled();
      expect(confirmMock).not.toHaveBeenCalled();
      expect(closeDbCalls().map(([, args]) => (args as { tabId: string }[])[0].tabId)).toEqual([tableA, tableB]);
    });

    it('closeProfileTables keeps the file tab when only table tabs remain besides it', () => {
      const keepFile = putFileTab('f1', { dirty: true });
      store().openTableTab('p1', null, 'public', 't1');
      const before = ids().filter(id => !store().tabList[id].table);

      store().closeProfileTables('p1');

      expect(ids().filter(id => !store().tabList[id].table)).toEqual(before);
      expect(ids()).toContain(keepFile);
    });

    it('clearProfile detaches the profile and keeps file and query', () => {
      const id = putFileTab('f1', { dirty: true }, 'text');
      useSqlTabStore.setState(s => {
        s.tabList[id].profileId = 'p1';
        s.tabList[id].database = 'db';
      });

      store().clearProfile('p1');

      expect(store().tabList[id]).toEqual({ profileId: null, database: null, file: fileOf({ dirty: true }) });
      expect(store().queryByTab[id]).toBe('text');
    });

    it('closing several tabs in a row: empty one at once, then the modals in order, then the last tab stays', async () => {
      const a = store().activeTab;
      const b = putDraft('B', 'SELECT 1');
      const c = putFileTab('C', { dirty: true });
      const d = putDraft('D', '');
      choiceMock.mockResolvedValue('secondary' as never);

      store().closeTab(a);
      expect(ids()).toEqual([b, c, d]);

      store().closeTab(b);
      store().closeTab(c);
      await vi.waitFor(() => expect(ids()).toEqual([d]));

      expect(choiceMock).toHaveBeenCalledTimes(2);
      expect(choiceMock.mock.calls[0][0]?.message).toContain('New query');
      expect(choiceMock.mock.calls[1][0]?.message).toContain('a.sql');

      store().closeTab(d);
      expect(ids()).toEqual([d]);
    });
  });

  describe('serializeTabs and restoreTabs', () => {
    it('round-trips the file info of a tab', () => {
      const id = putFileTab('f1', { encoding: 'GBK', bom: true, eol: 'lf', stamp: 'x:y', dirty: true }, 'q');

      const saved = store().serializeTabs();
      expect(saved.tabs.find(t => t.id === id)).toEqual({
        id,
        profileId: null,
        query: 'q',
        file: { path: A, encoding: 'GBK', bom: true, eol: 'lf', stamp: 'x:y', dirty: true },
      });

      store().reset();
      store().restoreTabs({ sqlTabs: saved.tabs, activeSqlTab: saved.activeTab } as never);
      expect(store().tabList[id].file).toEqual({
        path: A,
        encoding: 'GBK',
        bom: true,
        eol: 'lf',
        stamp: 'x:y',
        dirty: true,
      });
    });

    it('normalises missing or odd file fields on restore', () => {
      store().restoreTabs({
        sqlTabs: [
          { id: 'a', profileId: null, query: '', file: { path: A, encoding: '', eol: 'cr' } },
          { id: 'b', profileId: null, query: '', file: { path: '', encoding: 'GBK' } },
        ],
        activeSqlTab: 'a',
      } as never);

      expect(store().tabList.a.file).toEqual({
        path: A,
        encoding: 'UTF-8',
        bom: false,
        eol: 'crlf',
        stamp: '',
        dirty: false,
      });
      expect(store().tabList.b).toEqual({ profileId: null, database: null });
    });

    it('old workspace without file: tabs equal {profileId, database}, no file key, id duplicates are not restored', () => {
      store().restoreTabs({
        sqlTabs: [
          { id: 'a', profileId: 'p1', database: 'db', query: 'q1' },
          { id: 'b', profileId: null, query: 'q2' },
          { id: 'old', profileId: 'p1', query: '', table: { schema: 's', name: 'n' } },
        ],
        activeSqlTab: 'b',
      } as never);

      expect(store().tabList).toEqual({
        a: { profileId: 'p1', database: 'db' },
        b: { profileId: null, database: null },
      });
      expect(store().activeTab).toBe('b');
      expect(JSON.stringify(store().serializeTabs())).not.toContain('"file"');

      const before = store().tabList;
      store().restoreTabs({ sqlTabs: [{ id: 'x' }, { id: 'x' }] } as never);
      expect(store().tabList).toBe(before);
    });
  });

  describe('reset', () => {
    it('clears the busy flags so a restored tab with the same id can be saved', async () => {
      const id = putFileTab('f1');
      saveMock.mockReturnValueOnce(new Promise(() => {}) as never);
      void store().saveTab(id, 'save');
      expect(saveMock).toHaveBeenCalledTimes(1);

      store().reset();
      store().restoreTabs({ sqlTabs: [{ id, profileId: null, query: '', file: fileOf() }], activeSqlTab: id } as never);
      saveMock.mockResolvedValue({ status: 'saved', stamp: 'n' } as never);

      await expect(store().saveTab(id, 'saveAs')).resolves.toBe(false);
      expect(chooseSaveMock).toHaveBeenCalledTimes(1);
    });

    it('clears the dialog guard so the open dialog can be started again', async () => {
      chooseFilesMock.mockReturnValueOnce(new Promise(() => {}) as never);
      void store().openFilesDialog();
      expect(chooseFilesMock).toHaveBeenCalledTimes(1);

      store().reset();
      chooseFilesMock.mockResolvedValue(null as never);
      await store().openFilesDialog();

      expect(chooseFilesMock).toHaveBeenCalledTimes(2);
      expect(ids()).toHaveLength(1);
    });
  });
});
