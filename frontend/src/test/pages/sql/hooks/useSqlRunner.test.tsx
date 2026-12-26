import { act, renderHook } from '@testing-library/react';
import { CancelDbRequest, ConnectDb, ExecuteSql, FetchRows } from '@wails/S3Browser/internal/handlers/dbhandler';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC, showOutputMessages } from '@/common/utils/ipcUtils';
import i18n from '@/locales/i18n';
import { canLoadMore, useSqlRunner } from '@/pages/sql/hooks/useSqlRunner';
import DbProfileModal from '@/pages/sql/modals/dbProfile/DbProfileModal';
import { type DbProfile, useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { streamCursorRows } from '@/pages/sql/utils/dbObjectSource';
import { pgProfile, sqliteProfile } from '@/test/_helpers/dbProfiles';
import { statement } from '@/test/_helpers/sqlStatement';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock('@/common/utils/ipcUtils', () => ({
  callIPC: vi.fn(),
  invalidateLoads: vi.fn(),
  showOutputMessages: vi.fn(),
}));
vi.mock('@/pages/sql/modals/dbProfile/DbProfileModal', () => ({ default: { show: vi.fn() } }));
vi.mock('@/pages/sql/utils/dbObjectSource', () => ({ streamCursorRows: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  ExecuteSql: vi.fn(),
  FetchRows: vi.fn(),
  ConnectDb: vi.fn(),
  CloseDbTab: vi.fn(),
  DisconnectDb: vi.fn(),
  GetAllDbProfile: vi.fn(),
  CancelDbRequest: vi.fn(),
}));

const wrapper = ({ children }: { children: ReactNode }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
const mountRunner = () => renderHook(() => useSqlRunner(TAB), { wrapper });

const callIPCMock = vi.mocked(callIPC);
const modalMock = vi.mocked(DbProfileModal.show);
const TAB = 'tab-1';

const addSqlite = (isConnected: boolean) =>
  useDbProfileStore.setState(state => ({
    dbProfiles: { ...state.dbProfiles, 'sqlite-1': sqliteProfile('sqlite-1', { name: 'Local SQLite', isConnected }) },
  }));

type Options = {
  signal?: AbortSignal;
  showMessage?: boolean;
  resolveAction?: (output: unknown) => void;
  rejectAction?: (output: unknown) => void;
  ignoreError?: () => boolean;
};
type Call = [unknown, unknown, Options];
/** Replies of ConnectDb / ExecuteSql / FetchRows by binding. */
const reply = (map: { connect?: unknown; execute?: unknown; fetch?: unknown }) =>
  callIPCMock.mockImplementation((async (binding: unknown) => {
    if (binding === ExecuteSql) return map.execute;
    if (binding === FetchRows) return map.fetch;
    return map.connect;
  }) as never);

const callsOf = (binding: unknown) => callIPCMock.mock.calls.filter(c => c[0] === binding) as unknown as Call[];
/** requestId của mọi lời gọi tới một binding, theo thứ tự. */
const idsOf = (binding: unknown) => callsOf(binding).map(c => (c[1] as [{ requestId?: string }])[0].requestId);
/** Lời gọi tới backend treo lại để test tự trả kết quả; CancelDbRequest trả lời ngay. */
const pendingNative = () => {
  const answers: ((v: unknown) => void)[] = [];
  callIPCMock.mockImplementation(((binding: unknown) =>
    binding === CancelDbRequest ? Promise.resolve(true) : new Promise(r => answers.push(r))) as never);
  return answers;
};

describe('canLoadMore', () => {
  it.each([
    ['an open SELECT', { cursorId: 1, done: false }, true],
    ['a finished SELECT', { cursorId: 1, done: true }, false],
    ['a SELECT without cursor', { cursorId: null, done: false }, false],
    ['a failed statement', { cursorId: 1, done: false, error: { code: 'DBE006', message: 'x' } }, false],
    ['a statement that is not a SELECT', { kind: 'exec', cursorId: 1, done: false }, false],
  ])('is decided for %s', (_name, extra, expected) => {
    expect(canLoadMore(statement(extra))).toBe(expected);
  });
});

describe('useSqlRunner', () => {
  beforeEach(() => {
    useDbProfileStore.getState().reset();
    useDbProfileStore.setState({ dbProfiles: { 'mock-pg-local': pgProfile('mock-pg-local') } });
  });

  it('starts idle with no statements', () => {
    const { result } = mountRunner();
    expect(result.current).toMatchObject({
      runId: 0,
      statements: [],
      cancelled: false,
      running: false,
      loadingMore: false,
      canceling: false,
    });
  });

  describe('profile that does not exist', () => {
    it.each([
      ['null', null],
      ['an unknown id', 'nope'],
    ])('warns to select a profile for %s without calling the backend', async (_n, id) => {
      const { result } = mountRunner();
      await act(() => result.current.run(id, null, 'select 1'));
      expect(toast.warning).toHaveBeenCalledWith('Select a database profile first.');
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(result.current.running).toBe(false);
    });
  });

  describe('run on PostgreSQL', () => {
    const connectedPg = (isConnected: boolean, extra: Partial<DbProfile> = {}) =>
      useDbProfileStore.setState({
        dbProfiles: { 'mock-pg-local': pgProfile('mock-pg-local', { name: 'Local PG', isConnected, ...extra }) },
      });

    it('goes to the backend with the database of the tab', async () => {
      connectedPg(true);
      const one = statement();
      reply({ execute: { statements: [one] } });
      const { result } = mountRunner();

      await act(() => result.current.run('mock-pg-local', 'sales', 'select current_database()'));

      expect(callIPCMock).toHaveBeenCalledWith(
        ExecuteSql,
        [
          {
            profileId: 'mock-pg-local',
            tabId: TAB,
            sql: 'select current_database()',
            database: 'sales',
            requestId: expect.any(String),
          },
        ],
        expect.objectContaining({ showMessage: false })
      );
      expect(callsOf(ExecuteSql)[0][2]).not.toHaveProperty('signal');
      expect(result.current.statements).toEqual([one]);
    });

    it('omits the database for the login database (null)', async () => {
      connectedPg(true);
      reply({ execute: { statements: [] } });
      const { result } = mountRunner();

      await act(() => result.current.run('mock-pg-local', null, 'select 1'));

      expect(callsOf(ExecuteSql)[0][1]).toEqual([
        { profileId: 'mock-pg-local', tabId: TAB, sql: 'select 1', requestId: expect.any(String) },
      ]);
    });

    it.each([
      ['with a saved password', true],
      ['without a saved password', false],
    ])('only warns for a not connected profile %s: no connect, no modal, no run', async (_n, hasSecret) => {
      connectedPg(false, { hasSecret });
      modalMock.mockResolvedValue(true);
      reply({ connect: true, execute: { statements: [statement()] } });
      const { result } = mountRunner();

      await act(() => result.current.run('mock-pg-local', 'sales', 'select 1'));

      expect(toast.warning).toHaveBeenCalledTimes(1);
      expect(toast.warning).toHaveBeenCalledWith('Profile Local PG is not connected. Connect it first.');
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(modalMock).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
      expect(result.current).toMatchObject({ runId: 0, statements: [], cancelled: false, running: false });
    });

    it('keeps the previous result when the profile was disconnected and Run is asked again', async () => {
      connectedPg(true);
      const one = statement();
      reply({ execute: { statements: [one] } });
      const { result } = mountRunner();
      await act(() => result.current.run('mock-pg-local', null, 'select 1'));
      callIPCMock.mockClear();

      act(() => useDbProfileStore.getState().setConnected('mock-pg-local', false));
      await act(() => result.current.run('mock-pg-local', null, 'select 2'));

      expect(callIPCMock).not.toHaveBeenCalled();
      expect(modalMock).not.toHaveBeenCalled();
      expect(toast.warning).toHaveBeenCalledWith('Profile Local PG is not connected. Connect it first.');
      expect(result.current).toMatchObject({ runId: 1, statements: [one], running: false });
    });

    it('returns early without any call or toast when the profile is busy', async () => {
      connectedPg(false);
      useDbProfileStore.setState({ busy: { 'mock-pg-local': true } });
      const { result } = mountRunner();
      await act(() => result.current.run('mock-pg-local', 'sales', 'select 1'));
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(toast.warning).not.toHaveBeenCalled();
      expect(result.current.running).toBe(false);
    });

    it('warns about blank SQL', async () => {
      connectedPg(true);
      const { result } = mountRunner();
      await act(() => result.current.run('mock-pg-local', 'sales', '  '));
      expect(toast.warning).toHaveBeenCalledWith('There is no SQL to run.');
      expect(callIPCMock).not.toHaveBeenCalled();
    });
  });

  describe('run on SQLite', () => {
    it.each(['', '   \n'])('warns instead of running blank SQL (%j)', async sql => {
      addSqlite(true);
      const { result } = mountRunner();
      await act(() => result.current.run('sqlite-1', null, sql));
      expect(toast.warning).toHaveBeenCalledWith('There is no SQL to run.');
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('sends the SQL of this tab and keeps the statements with a new run id', async () => {
      addSqlite(true);
      const one = statement();
      reply({ execute: { statements: [one] } });
      const { result } = mountRunner();

      await act(() => result.current.run('sqlite-1', null, 'select 1'));

      expect(callIPCMock).toHaveBeenCalledWith(
        ExecuteSql,
        [{ profileId: 'sqlite-1', tabId: TAB, sql: 'select 1', requestId: expect.any(String) }],
        expect.objectContaining({ showMessage: false })
      );
      expect(result.current).toMatchObject({ runId: 1, statements: [one], cancelled: false, running: false });
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('keeps every statement of a script, a failed one included', async () => {
      addSqlite(true);
      const list = [
        statement({ kind: 'exec', rows: [], rowsAffected: 2 }),
        statement({ index: 1, error: { code: 'DBE006', message: 'boom' } }),
      ];
      reply({ execute: { statements: list } });
      const { result } = mountRunner();

      await act(() => result.current.run('sqlite-1', null, 'a; b'));

      expect(result.current.statements).toEqual(list);
    });

    it('shows no statements when the call returns nothing (timeout)', async () => {
      addSqlite(true);
      reply({ execute: null });
      const { result } = mountRunner();
      await act(() => result.current.run('sqlite-1', null, 'select 1'));
      expect(result.current).toMatchObject({ runId: 1, statements: [], running: false });
    });

    it('only warns for a not connected SQLite profile and leaves it disconnected', async () => {
      addSqlite(false);
      reply({ connect: true, execute: { statements: [statement()] } });
      const { result } = mountRunner();

      await act(() => result.current.run('sqlite-1', null, 'select 1'));

      expect(toast.warning).toHaveBeenCalledTimes(1);
      expect(toast.warning).toHaveBeenCalledWith('Profile Local SQLite is not connected. Connect it first.');
      expect(callsOf(ConnectDb)).toHaveLength(0);
      expect(callsOf(ExecuteSql)).toHaveLength(0);
      expect(useDbProfileStore.getState().dbProfiles['sqlite-1']?.isConnected).toBe(false);
      expect(result.current).toMatchObject({ runId: 0, statements: [], running: false });
    });

    it('is running until the call settles', async () => {
      addSqlite(true);
      let finish: (v: unknown) => void = () => {};
      callIPCMock.mockImplementation((() => new Promise(r => (finish = r))) as never);
      const { result } = mountRunner();

      let pending!: Promise<void>;
      act(() => {
        pending = result.current.run('sqlite-1', null, 'select 1');
      });
      expect(result.current.running).toBe(true);

      await act(async () => {
        finish({ statements: [] });
        await pending;
      });
      expect(result.current.running).toBe(false);
    });
  });

  describe('cancel and re-run', () => {
    const SAVED = 'The SQL was already saved on the server before it could be canceled.';
    type Hook = ReturnType<typeof mountRunner>['result'];
    const start = (result: Hook, sql = 'select 1') => {
      let pending!: Promise<void>;
      act(() => {
        pending = result.current.run('sqlite-1', null, sql);
      });
      return pending;
    };
    const answer = (resolve: (v: unknown) => void, value: unknown, pending: Promise<void>) =>
      act(async () => {
        resolve(value);
        await pending;
      });

    beforeEach(() => addSqlite(true));

    it('F17 step 2/4: Cancel asks native once with the id of the run and keeps it running until the result arrives', async () => {
      const answers = pendingNative();
      const { result } = mountRunner();
      const pending = start(result);
      expect(result.current).toMatchObject({ running: true, canceling: false });

      act(() => result.current.cancel());
      act(() => result.current.cancel());

      expect(idsOf(ExecuteSql)).toEqual([expect.any(String)]);
      expect(idsOf(CancelDbRequest)).toEqual(idsOf(ExecuteSql));
      expect(callsOf(CancelDbRequest)[0][2]).toMatchObject({ showMessage: false });
      expect(result.current).toMatchObject({ running: true, canceling: true, cancelled: false, statements: [] });

      const statements = [
        statement(),
        statement({ index: 1, kind: 'affected', rows: [], error: { code: 'cancelled', message: '' } }),
      ];
      await answer(answers[0], { statements, wrote: true }, pending);

      expect(result.current).toMatchObject({ runId: 1, running: false, canceling: false, cancelled: false });
      expect(result.current.statements).toEqual(statements);
      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('F17 step 5: drops the cursor of a result that arrives after Cancel and marks it truncated', async () => {
      const answers = pendingNative();
      const { result } = mountRunner();
      const pending = start(result);
      act(() => result.current.cancel());
      const first = statement({ rows: [['1']] });
      const last = statement({ index: 1, rows: [['2']], cursorId: 7, done: false });

      await answer(answers[0], { statements: [first, last] }, pending);

      expect(result.current.statements).toEqual([first, { ...last, cursorId: null, truncated: true }]);
      expect(result.current.cancelled).toBe(false);
      await act(() => result.current.loadMore());
      expect(callsOf(FetchRows)).toHaveLength(0);
    });

    it.each([
      ['no body', null],
      ['no statements', { statements: [] }],
    ])(
      'F17 step 5: shows the run as canceled when the canceled call returns %s, until the next run',
      async (_n, body) => {
        const answers = pendingNative();
        const { result } = mountRunner();
        const pending = start(result);
        act(() => result.current.cancel());

        await answer(answers[0], body, pending);

        expect(result.current).toMatchObject({ cancelled: true, canceling: false, running: false, statements: [] });
        const next = start(result, 'select 2');
        await answer(answers[1], { statements: [statement()] }, next);
        expect(result.current).toMatchObject({ cancelled: false, canceling: false });
      }
    );

    it('cancel does nothing when nothing is running', () => {
      const { result } = mountRunner();
      act(() => result.current.cancel());
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(result.current).toMatchObject({ canceling: false, cancelled: false });
    });

    it('F17 step 4: sends no second statement while one is running or canceling', async () => {
      const answers = pendingNative();
      const { result } = mountRunner();
      const pending = start(result);

      start(result, 'select 2');
      expect(callsOf(ExecuteSql)).toHaveLength(1);
      expect(callsOf(CancelDbRequest)).toHaveLength(0);
      act(() => result.current.cancel());
      start(result, 'select 3');
      expect(callsOf(ExecuteSql)).toHaveLength(1);

      await answer(answers[0], { statements: [statement({ sql: 'select 1' })] }, pending);
      expect(result.current).toMatchObject({ runId: 1, running: false });
      start(result, 'select 4');
      expect(callsOf(ExecuteSql)).toHaveLength(2);
    });

    it.each(['resolveAction', 'rejectAction'] as const)(
      'F17 step 2: shows the backend messages through %s only while the tab still waits for the run',
      async action => {
        const answers = pendingNative();
        const { result } = mountRunner();
        const pending = start(result);
        const [, , options] = callsOf(ExecuteSql)[0];
        expect(options).toMatchObject({ showMessage: false });
        expect(options).not.toHaveProperty('signal');
        const output = { result: action === 'resolveAction', messageList: [], body: null };

        act(() => options[action]?.(output));
        expect(showOutputMessages).toHaveBeenCalledExactlyOnceWith(output);

        act(() => result.current.detach());
        act(() => options[action]?.(output));
        expect(showOutputMessages).toHaveBeenCalledTimes(1);
        await answer(answers[0], null, pending);
      }
    );

    it.each([
      ['detach', true, 1],
      ['detach', false, 0],
      ['detach', null, 0],
      ['unmount', true, 1],
      ['unmount', false, 0],
      ['unmount', null, 0],
    ] as const)(
      'F17 step 3/9: %s cancels the run; a late result with wrote=%s gives %i toast and no state',
      async (leave, wrote, toasts) => {
        const answers = pendingNative();
        const { result, unmount } = mountRunner();
        const pending = start(result);

        act(() => (leave === 'detach' ? result.current.detach() : unmount()));
        expect(idsOf(CancelDbRequest)).toEqual(idsOf(ExecuteSql));
        if (leave === 'detach') expect(result.current).toMatchObject({ running: false, canceling: false });

        await answer(answers[0], wrote === null ? null : { statements: [statement()], wrote }, pending);

        expect(vi.mocked(toast.success).mock.calls).toEqual(toasts ? [[SAVED]] : []);
        expect(toast.error).not.toHaveBeenCalled();
        expect(result.current).toMatchObject({ runId: 0, statements: [] });
      }
    );

    it('F17 step 4: detach while canceling stops waiting, asks native only once and lets a new run start', () => {
      pendingNative();
      const { result } = mountRunner();
      start(result);
      act(() => result.current.cancel());

      act(() => result.current.detach());

      expect(result.current).toMatchObject({ running: false, canceling: false });
      expect(callsOf(CancelDbRequest)).toHaveLength(1);
      start(result, 'select 2');
      expect(callsOf(ExecuteSql)).toHaveLength(2);
    });

    it.each(['detach', 'unmount'] as const)(
      'F17 step 13: the run ignores a thrown error only once nobody waits for it (%s)',
      leave => {
        pendingNative();
        const { result, unmount } = mountRunner();
        start(result);
        const [, , options] = callsOf(ExecuteSql)[0];
        expect(options.ignoreError?.()).toBe(false);

        // Bấm Huỷ mà còn ở tab: lỗi ném ra vẫn phải hiện.
        act(() => result.current.cancel());
        expect(options.ignoreError?.()).toBe(false);

        act(() => (leave === 'detach' ? result.current.detach() : unmount()));
        expect(options.ignoreError?.()).toBe(true);
      }
    );

    it('detach when idle does not throw', () => {
      const { result } = mountRunner();
      expect(() => act(() => result.current.detach())).not.toThrow();
      expect(result.current.running).toBe(false);
    });

    it('unmount without a run does not throw', () => {
      const { unmount } = mountRunner();
      expect(() => unmount()).not.toThrow();
    });
  });

  describe('F17 step 13: a backend call that throws', () => {
    type Ipc = typeof import('@/common/utils/ipcUtils');
    const ok = (body: unknown) => ({ result: true, messageList: [], body }) as never;
    let fail: (reason: unknown) => void;
    const hanging = () =>
      new Promise((_resolve, reject) => {
        fail = reject;
      }) as never;

    beforeEach(async () => {
      addSqlite(true);
      const actual = await vi.importActual<Ipc>('@/common/utils/ipcUtils');
      callIPCMock.mockImplementation(actual.callIPC as never);
      vi.mocked(CancelDbRequest).mockResolvedValue(ok(true));
    });

    const CASES = [
      ['closing the tab', 'detach', 0],
      ['unmounting', 'unmount', 0],
      ['only pressing Cancel', 'cancel', 1],
    ] as const;

    it.each(CASES)('of a run after %s (%s) shows %i toast', async (_n, step, toasts) => {
      vi.mocked(ExecuteSql).mockImplementation(hanging);
      const { result, unmount } = mountRunner();
      let pending!: Promise<void>;
      act(() => {
        pending = result.current.run('sqlite-1', null, 'select 1');
      });

      act(() => (step === 'unmount' ? unmount() : result.current[step]()));
      await act(async () => {
        fail(new Error('boom'));
        await pending;
      });

      expect(toast.error).toHaveBeenCalledTimes(toasts);
    });

    it.each(CASES)('of a page load after %s (%s) shows %i toast', async (_n, step, toasts) => {
      vi.mocked(ExecuteSql).mockResolvedValue(ok({ statements: [statement({ cursorId: 7, done: false })] }));
      vi.mocked(FetchRows).mockImplementation(hanging);
      const { result, unmount } = mountRunner();
      await act(() => result.current.run('sqlite-1', null, 'select * from t'));
      let fetching!: Promise<void>;
      act(() => {
        fetching = result.current.loadMore();
      });

      act(() => {
        if (step === 'unmount') unmount();
        else if (step === 'detach') result.current.detach();
        // Huỷ lượt tải thêm khi còn ở tab: qua công tắc Fetch All.
        else result.current.setFetchAllRows(false);
      });
      await act(async () => {
        fail(new Error('boom'));
        await fetching;
      });

      expect(toast.error).toHaveBeenCalledTimes(toasts);
    });
  });

  describe('loadMore', () => {
    const open = (extra = {}) => statement({ rows: [['1'], ['2']], cursorId: 7, done: false, ...extra });

    const runOpen = async (statements = [open()]) => {
      addSqlite(true);
      const hook = mountRunner();
      reply({ execute: { statements }, fetch: undefined });
      await act(() => hook.result.current.run('sqlite-1', null, 'select * from t'));
      return hook;
    };

    it('appends the next page to the last statement and keeps asking while not done', async () => {
      const { result } = await runOpen();
      reply({ fetch: { rows: [['3']], done: false } });

      await act(() => result.current.loadMore());

      expect(callsOf(FetchRows).at(-1)?.[1]).toEqual([
        { tabId: TAB, cursorId: 7, all: false, requestId: expect.any(String) },
      ]);
      expect(callsOf(FetchRows).at(-1)?.[2]).not.toHaveProperty('signal');
      expect(result.current.statements[0]).toMatchObject({ rows: [['1'], ['2'], ['3']], done: false });
      expect(result.current.loadingMore).toBe(false);

      reply({ fetch: { rows: [], done: true } });
      await act(() => result.current.loadMore());
      expect(result.current.statements[0]).toMatchObject({ rows: [['1'], ['2'], ['3']], done: true });
    });

    it('stops asking once the last page arrived, even if it is shorter than a full page', async () => {
      const { result } = await runOpen();
      reply({ fetch: { rows: [['3']], done: true } });
      await act(() => result.current.loadMore());
      const before = callsOf(FetchRows).length;

      await act(() => result.current.loadMore());

      expect(callsOf(FetchRows)).toHaveLength(before);
      expect(canLoadMore(result.current.statements[0])).toBe(false);
    });

    it('treats a failed fetch as done and keeps the rows it has', async () => {
      const { result } = await runOpen();
      reply({ fetch: null });

      await act(() => result.current.loadMore());

      expect(result.current.statements[0]).toMatchObject({ rows: [['1'], ['2']], done: true });
      expect(result.current.loadingMore).toBe(false);
    });

    it('does nothing when the last statement has no cursor', async () => {
      const { result } = await runOpen([statement()]);
      await act(() => result.current.loadMore());
      expect(callsOf(FetchRows)).toHaveLength(0);
    });

    it('does not start a second fetch while one is running', async () => {
      const { result } = await runOpen();
      let finish: (v: unknown) => void = () => {};
      callIPCMock.mockImplementation((() => new Promise(r => (finish = r))) as never);

      let first!: Promise<void>;
      act(() => {
        first = result.current.loadMore();
      });
      expect(result.current.loadingMore).toBe(true);
      await act(() => result.current.loadMore());
      expect(callsOf(FetchRows)).toHaveLength(1);

      await act(async () => {
        finish({ rows: [], done: true });
        await first;
      });
      expect(result.current.loadingMore).toBe(false);
    });

    it('F17 step 9: cancels the page being loaded when a new run starts and drops it', async () => {
      const { result } = await runOpen();
      let finish: (v: unknown) => void = () => {};
      callIPCMock.mockImplementation(((binding: unknown) => {
        if (binding === FetchRows) return new Promise(r => (finish = r));
        return Promise.resolve(binding === ExecuteSql ? { statements: [statement({ sql: 'select 9' })] } : true);
      }) as never);

      let fetching!: Promise<void>;
      act(() => {
        fetching = result.current.loadMore();
      });
      await act(() => result.current.run('sqlite-1', null, 'select 9'));
      expect(idsOf(CancelDbRequest)).toEqual(idsOf(FetchRows));
      expect(result.current.loadingMore).toBe(false);

      await act(async () => {
        finish({ rows: [['late']], done: true });
        await fetching;
      });
      expect(result.current.statements.map(s => s.sql)).toEqual(['select 9']);
      expect(result.current.statements[0].rows).toEqual([['1']]);
    });

    it.each(['detach', 'unmount'] as const)('F17 step 9: %s while loading more cancels the fetch', async leave => {
      const { result, unmount } = await runOpen();
      pendingNative();
      act(() => {
        void result.current.loadMore();
      });
      expect(result.current.loadingMore).toBe(true);

      act(() => (leave === 'detach' ? result.current.detach() : unmount()));

      expect(idsOf(CancelDbRequest)).toEqual(idsOf(FetchRows));
      if (leave === 'detach') expect(result.current.loadingMore).toBe(false);
    });

    it.each([
      [
        'a page that is not the last',
        { rows: [['3']], done: false },
        { rows: [['1'], ['2'], ['3']], done: false, cursorId: null, truncated: true },
      ],
      [
        'the last page',
        { rows: [['3']], done: true },
        { rows: [['1'], ['2'], ['3']], done: true, cursorId: null, truncated: false },
      ],
      ['no page', null, { rows: [['1'], ['2']], cursorId: null, truncated: true }],
    ])('F17 step 6: after a cancel keeps %s and marks the result', async (_n, page, expected) => {
      const { result } = await runOpen();
      const answers = pendingNative();
      let fetching!: Promise<void>;
      act(() => {
        fetching = result.current.loadMore();
      });

      act(() => result.current.setFetchAllRows(false));
      expect(idsOf(CancelDbRequest)).toEqual(idsOf(FetchRows));
      expect(result.current.loadingMore).toBe(true);

      await act(async () => {
        answers[0](page);
        await fetching;
      });
      expect(result.current.statements[0]).toMatchObject(expected);
      expect(result.current.loadingMore).toBe(false);
    });

    it.each(['detach', 'unmount', 'a new run'] as const)(
      'F17 step 13: the page load ignores a thrown error only once nobody waits for it (%s)',
      async leave => {
        const { result, unmount } = await runOpen();
        pendingNative();
        act(() => {
          void result.current.loadMore();
        });
        const [, , options] = callsOf(FetchRows)[0];
        expect(options.ignoreError?.()).toBe(false);

        act(() => result.current.setFetchAllRows(false));
        expect(idsOf(CancelDbRequest)).toEqual(idsOf(FetchRows));
        expect(options.ignoreError?.()).toBe(false);

        act(() => {
          if (leave === 'detach') result.current.detach();
          else if (leave === 'unmount') unmount();
          else void result.current.run('sqlite-1', null, 'select 2');
        });
        expect(options.ignoreError?.()).toBe(true);
      }
    );

    it('after detach loadMore does not call FetchRows and the statements stay', async () => {
      const { result } = await runOpen();
      const before = result.current.statements;

      act(() => result.current.detach());
      await act(() => result.current.loadMore());

      expect(callsOf(FetchRows)).toHaveLength(0);
      expect(result.current.statements).toBe(before);
      expect(result.current.statements[0].rows).toEqual([['1'], ['2']]);
    });

    it('does not ask for more when the failing last statement has an error', async () => {
      const { result } = await runOpen([open({ error: { code: 'DBE006', message: 'x' } })]);
      await act(() => result.current.loadMore());
      expect(callsOf(FetchRows)).toHaveLength(0);
    });

    describe('with full pages of 10,000 rows', () => {
      const PAGE = 10_000;
      const page = (from: number, count = PAGE) => Array.from({ length: count }, (_, i) => [String(from + i)]);

      it('appends a 10,000-row page after a 10,000-row first page in order, and stops on done', async () => {
        const { result } = await runOpen([open({ rows: page(0) })]);
        expect(result.current.statements[0].rows).toHaveLength(PAGE);

        reply({ fetch: { rows: page(PAGE), done: false } });
        await act(() => result.current.loadMore());
        let rows = result.current.statements[0].rows;
        expect(rows).toHaveLength(2 * PAGE);
        expect(rows[0]).toEqual(['0']);
        expect(rows[PAGE - 1]).toEqual(['9999']);
        expect(rows[PAGE]).toEqual(['10000']);
        expect(rows[2 * PAGE - 1]).toEqual(['19999']);
        expect(result.current.statements[0].done).toBe(false);

        reply({ fetch: { rows: page(2 * PAGE, 1234), done: true } });
        await act(() => result.current.loadMore());
        rows = result.current.statements[0].rows;
        expect(rows).toHaveLength(2 * PAGE + 1234);
        expect(rows[2 * PAGE]).toEqual(['20000']);
        expect(rows.at(-1)).toEqual(['21233']);
        expect(result.current.statements[0].done).toBe(true);

        const calls = callsOf(FetchRows).length;
        await act(() => result.current.loadMore());
        expect(callsOf(FetchRows)).toHaveLength(calls);
        for (const call of callsOf(FetchRows)) {
          expect(call[1]).toEqual([{ tabId: TAB, cursorId: 7, all: false, requestId: expect.any(String) }]);
        }
      });

      it('does not mutate the rows array of the previous page when appending', async () => {
        const first = page(0);
        const { result } = await runOpen([open({ rows: first })]);
        reply({ fetch: { rows: page(PAGE), done: true } });

        await act(() => result.current.loadMore());

        expect(first).toHaveLength(PAGE);
        expect(result.current.statements[0].rows).not.toBe(first);
      });

      it('keeps asking for the next page even when a full page is smaller than 10,000, until done', async () => {
        const { result } = await runOpen([open({ rows: page(0, 500) })]);
        reply({ fetch: { rows: page(500, 500), done: false } });
        await act(() => result.current.loadMore());
        expect(result.current.statements[0]).toMatchObject({ done: false });
        expect(canLoadMore(result.current.statements[0])).toBe(true);
        expect(result.current.statements[0].rows).toHaveLength(1000);
      });
    });
  });

  describe('fetch all rows', () => {
    const streamMock = vi.mocked(streamCursorRows);
    type OnPage = (page: { rows: (string | null)[][]; done: boolean }) => void;
    let info: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      info = vi.spyOn(console, 'info').mockImplementation(() => {});
    });
    afterEach(() => info.mockRestore());

    const runOpen = async () => {
      addSqlite(true);
      const hook = mountRunner();
      reply({ execute: { statements: [statement({ rows: [['1']], cursorId: 7, done: false })] } });
      await act(() => hook.result.current.run('sqlite-1', null, 'select * from t'));
      return hook;
    };

    it('streams every page into the last statement and finishes on the last page', async () => {
      streamMock.mockImplementation((async (_t: string, _c: number, _s: AbortSignal, onPage: OnPage) => {
        onPage({ rows: [['2']], done: false });
        onPage({ rows: [['3']], done: true });
        return true;
      }) as never);
      const { result } = await runOpen();

      await act(async () => result.current.setFetchAllRows(true));

      expect(streamMock).toHaveBeenCalledWith(
        TAB,
        7,
        expect.any(AbortSignal),
        expect.any(Function),
        expect.objectContaining({ requestId: expect.any(String) })
      );
      expect(result.current.fetchAll).toBe(true);
      expect(result.current.loadingMore).toBe(false);
      expect(result.current.statements[0]).toMatchObject({ rows: [['1'], ['2'], ['3']], done: true, cursorId: null });
      expect(info).toHaveBeenCalledWith(
        'SQL Fetch All stream completed',
        expect.objectContaining({ rows: 2, outcome: 'completed' })
      );

      await act(async () => result.current.setFetchAllRows(true));
      expect(streamMock).toHaveBeenCalledTimes(1);
    });

    it('marks the statement done when the stream ends early', async () => {
      streamMock.mockResolvedValue(false);
      const { result } = await runOpen();

      await act(async () => result.current.setFetchAllRows(true));

      expect(result.current.statements[0]).toMatchObject({ rows: [['1']], done: true, cursorId: null });
      expect(info).toHaveBeenCalledWith(
        'SQL Fetch All stream completed',
        expect.objectContaining({ outcome: 'incomplete' })
      );
    });

    it.each([
      ['an Error', new Error('boom'), 'boom'],
      ['a non-Error', 'plain', 'plain'],
    ])('toasts and finishes when the stream rejects with %s', async (_n, reason, description) => {
      streamMock.mockRejectedValue(reason);
      const { result } = await runOpen();

      await act(async () => result.current.setFetchAllRows(true));

      expect(toast.error).toHaveBeenCalledWith(expect.any(String), { description });
      expect(result.current.statements[0]).toMatchObject({ done: true, cursorId: null });
      expect(info).toHaveBeenCalledWith(
        'SQL Fetch All stream completed',
        expect.objectContaining({ outcome: 'failed' })
      );
    });

    it('does nothing without a cursor', async () => {
      const { result } = mountRunner();
      await act(async () => result.current.setFetchAllRows(true));
      expect(streamMock).not.toHaveBeenCalled();
    });

    it.each([
      [
        'closes before the last page',
        { rows: [['2']], done: false },
        false,
        { done: false, cursorId: null, truncated: true },
      ],
      [
        'still delivers the last page',
        { rows: [['2']], done: true },
        true,
        { done: true, cursorId: null, truncated: false },
      ],
    ])(
      'F17 step 8: unticking asks native to cancel and keeps loading until the stream that %s ends',
      async (_n, page, completed, marks) => {
        let onPage!: OnPage;
        let release!: (v: boolean) => void;
        streamMock.mockImplementation(((_t: string, _c: number, _s: AbortSignal, cb: OnPage) => {
          onPage = cb;
          return new Promise<boolean>(r => {
            release = r;
          });
        }) as never);
        const { result } = await runOpen();
        await act(async () => result.current.setFetchAllRows(true));
        const call = streamMock.mock.calls[0] as unknown[];
        const signal = call[2] as AbortSignal;
        const request = call[4] as { requestId: string };

        await act(async () => result.current.setFetchAllRows(false));

        expect(idsOf(CancelDbRequest)).toEqual([request.requestId]);
        expect(signal.aborted).toBe(false);
        expect(result.current).toMatchObject({ fetchAll: false, loadingMore: true });
        expect(result.current.statements[0]).toMatchObject({ done: false, cursorId: 7 });

        await act(async () => {
          onPage(page);
          release(completed);
        });

        expect(result.current.statements[0]).toMatchObject({ rows: [['1'], ['2']], ...marks });
        expect(result.current.loadingMore).toBe(false);
        expect(toast.error).not.toHaveBeenCalled();
      }
    );

    it('RG-F17-02: loads one page, then fetches all the rest until the result is done', async () => {
      streamMock.mockImplementation((async (_t: string, _c: number, _s: AbortSignal, onPage: OnPage) => {
        onPage({ rows: [['3']], done: true });
        return true;
      }) as never);
      const { result } = await runOpen();
      reply({ fetch: { rows: [['2']], done: false } });
      await act(() => result.current.loadMore());

      await act(async () => result.current.setFetchAllRows(true));

      expect(result.current.statements[0]).toMatchObject({
        rows: [['1'], ['2'], ['3']],
        done: true,
        cursorId: null,
        truncated: false,
      });
      expect(result.current.loadingMore).toBe(false);
    });

    it('turning the switch off with nothing running changes nothing', async () => {
      const { result } = await runOpen();
      await act(async () => result.current.setFetchAllRows(false));
      expect(result.current.statements[0]).toMatchObject({ done: false, cursorId: 7 });
    });

    /** Bật Fetch All với stream treo: test tự đưa trang hoặc lỗi. */
    const startStream = async () => {
      let onPage!: OnPage;
      let release!: (v: boolean) => void;
      let reject!: (e: unknown) => void;
      streamMock.mockImplementation(((_t: string, _c: number, _s: AbortSignal, cb: OnPage) => {
        onPage = cb;
        return new Promise<boolean>((res, rej) => {
          release = res;
          reject = rej;
        });
      }) as never);
      const hook = await runOpen();
      await act(async () => hook.result.current.setFetchAllRows(true));
      return {
        ...hook,
        onPage: (page: Parameters<OnPage>[0]) => onPage(page),
        release: (v: boolean) => release(v),
        reject: (e: unknown) => reject(e),
      };
    };

    it.each(['detach', 'unmount'] as const)(
      'F17 step 9: drops a page and a stream error that arrive after %s, without toast',
      async leave => {
        const { result, unmount, onPage, reject } = await startStream();
        act(() => (leave === 'detach' ? result.current.detach() : unmount()));
        const before = result.current.statements;

        await act(async () => {
          onPage({ rows: [['late']], done: false });
          reject(new Error('stream broke'));
        });

        expect(toast.error).not.toHaveBeenCalled();
        expect(result.current.statements).toBe(before);
        expect(result.current.statements[0].rows).toEqual([['1']]);
      }
    );

    it('F17 step 8: stays silent and marks the result truncated when the stream rejects after the switch is turned off', async () => {
      const { result, reject } = await startStream();
      await act(async () => result.current.setFetchAllRows(false));
      expect(result.current.loadingMore).toBe(true);

      await act(async () => reject(new Error('stream broke')));

      expect(toast.error).not.toHaveBeenCalled();
      expect(result.current.statements[0]).toMatchObject({ rows: [['1']], cursorId: null, truncated: true });
      expect(result.current.loadingMore).toBe(false);
      expect(info).toHaveBeenCalledWith(
        'SQL Fetch All stream completed',
        expect.objectContaining({ outcome: 'cancelled' })
      );
    });

    it('stays silent when the stream rejects after being cancelled', async () => {
      let reject!: (e: unknown) => void;
      streamMock.mockImplementation(
        (() =>
          new Promise<boolean>((_r, rej) => {
            reject = rej;
          })) as never
      );
      const { result } = await runOpen();
      await act(async () => result.current.setFetchAllRows(true));

      await act(async () => {
        result.current.detach();
        reject(new Error('aborted'));
      });

      expect(idsOf(CancelDbRequest)).toHaveLength(1);
      expect(toast.error).not.toHaveBeenCalled();
      expect(info).toHaveBeenCalledWith(
        'SQL Fetch All stream completed',
        expect.objectContaining({ outcome: 'cancelled' })
      );
    });
  });
});
