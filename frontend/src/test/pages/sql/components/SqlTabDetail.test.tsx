import type { EditorView } from '@codemirror/view';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConnectDb, ExecuteSql, FetchRows, OpenDatabase } from '@wails/S3Browser/internal/handlers/dbhandler';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import SqlTabDetail from '@/pages/sql/components/SqlTabDetail';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { formatEditorSql } from '@/pages/sql/utils/sqlFormat';
import { createView } from '@/test/_helpers/codemirror';
import { pgProfile, sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

type EditorProps = {
  viewRef: { current: EditorView | null };
  dialect: string | null;
  onFormat: () => void;
  onFind: () => void;
  onExecute: () => void;
  onDocChange: () => void;
};

const editor = vi.hoisted(() => ({ props: null as unknown, view: null as unknown, mount: true }));

// Editor thật được kiểm tra riêng; ở đây mock trả cho trang một view thật cùng các callback của nó.
vi.mock('@/pages/sql/components/sqlEditor/SqlEditor', () => ({
  default: function EditorMock(props: EditorProps) {
    editor.props = props;
    useEffect(() => {
      props.viewRef.current = editor.mount ? (editor.view as EditorView) : null;
    });
    return <div data-testid="editor" data-dialect={String(props.dialect)} />;
  },
}));
vi.mock('@/pages/sql/utils/sqlFormat', () => ({ formatEditorSql: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  ConnectDb: vi.fn(),
  CloseDbTab: vi.fn(),
  ExecuteSql: vi.fn(),
  FetchRows: vi.fn(),
  GetAllDbProfile: vi.fn(),
  OpenDatabase: vi.fn(),
  GetSchemaTree: vi.fn(),
  ListDatabases: vi.fn(),
  CloseDatabase: vi.fn(),
}));
const result = vi.hoisted(() => ({ props: null as unknown }));
vi.mock('@/pages/sql/components/sqlResult/SqlResultPanel', () => ({
  default: (props: Record<string, unknown>) => {
    result.props = props;
    return <div data-testid="result" />;
  },
}));

const callIPCMock = vi.mocked(callIPC);

/** Thêm profile SQLite (profile được backend cung cấp nên store không có sẵn profile khi khởi tạo). */
const addSqlite = (isConnected = false) =>
  useDbProfileStore.setState(state => ({
    dbProfiles: { ...state.dbProfiles, 'sqlite-1': sqliteProfile('sqlite-1', { name: 'Local SQLite', isConnected }) },
  }));

const props = () => editor.props as EditorProps;
const view = () => editor.view as EditorView;
const tabId = () => useSqlTabStore.getState().activeTab;
const profileIdOfTab = () => useSqlTabStore.getState().tabList[tabId()].profileId;
const flush = () => act(async () => {});

const picker = () => screen.getAllByRole('button').find(b => b.getAttribute('aria-haspopup') === 'listbox')!;

async function pickProfile(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(picker());
  await user.click(await screen.findByRole('option', { name, hidden: true }));
}

function renderDetail(profileId: string | null = null) {
  if (profileId) useSqlTabStore.getState().setTabProfile(tabId(), profileId);
  return renderWithProviders(<SqlTabDetail tabId={tabId()} />);
}

const views: EditorView[] = [];

describe('SqlTabDetail', () => {
  beforeEach(() => {
    useDbProfileStore.getState().reset();
    useDbProfileStore.setState({
      dbProfiles: toProfileMap(
        pgProfile('mock-pg-local', { name: 'Local PostgreSQL' }),
        pgProfile('mock-pg-staging', { name: 'Staging PostgreSQL' })
      ),
    });
    useSqlTabStore.getState().reset();
    useDbTreeStore.getState().reset();
    editor.view = createView('select 1', { anchor: 0 });
    views.push(editor.view as EditorView);
    editor.mount = true;
  });

  afterEach(() => {
    vi.useRealTimers();
    for (const v of views.splice(0)) v.destroy();
  });

  it('shows the toolbar and the editor with the standard dialect when no profile is chosen', () => {
    renderDetail();
    expect(screen.getByTestId('editor')).toHaveAttribute('data-dialect', 'null');
    expect(screen.getByRole('button', { name: 'Run SQL' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Connect' })).toBeDisabled();
  });

  it.each([
    ['mock-pg-local', 'postgresql'],
    ['sqlite-1', 'sqlite'],
  ])('gives the editor the dialect of the chosen profile (%s)', (id, dialect) => {
    addSqlite();
    renderDetail(id);
    expect(screen.getByTestId('editor')).toHaveAttribute('data-dialect', dialect);
  });

  it.each([
    ['mysql', 'mysql'],
    ['mariadb', 'mariadb'],
    ['sqlserver', 'mssql'],
  ] as const)('gives the editor the %s dialect %s', (provider, dialect) => {
    useDbProfileStore.setState({
      dbProfiles: toProfileMap(pgProfile('net-1', { provider, name: 'Net', config: { host: 'h', port: 1 } })),
    });
    renderDetail('net-1');
    expect(screen.getByTestId('editor')).toHaveAttribute('data-dialect', dialect);
  });

  describe('autocomplete schema', () => {
    const schemaOf = () => (editor.props as { schema: unknown }).schema;
    const setTree = (tableNames: string[]) =>
      act(() =>
        useDbTreeStore.setState({
          trees: { 'sqlite-1': { status: 'ready', provider: 'sqlite', nodes: [], tableNames, databases: [], dbs: {} } },
        })
      );

    it('is empty for SQLite until its tree is loaded', () => {
      addSqlite();
      renderDetail('sqlite-1');
      expect(schemaOf()).toBeUndefined();
    });

    it('lists the tables and views of the SQLite tree, and follows a refresh', () => {
      addSqlite();
      renderDetail('sqlite-1');

      setTree(['users', 'v_users']);
      expect(schemaOf()).toEqual({ users: [], v_users: [] });

      setTree(['orders']);
      expect(schemaOf()).toEqual({ orders: [] });
    });

    it('is empty again when the tree is dropped', () => {
      addSqlite();
      renderDetail('sqlite-1');
      setTree(['users']);

      act(() => useDbTreeStore.getState().dropProfile('sqlite-1'));

      expect(schemaOf()).toBeUndefined();
    });

    const pgTree = (dbs: Record<string, string[]>, databases = Object.keys(dbs)) =>
      act(() =>
        useDbTreeStore.setState({
          trees: {
            'mock-pg-local': {
              status: 'ready',
              provider: 'postgres',
              nodes: [],
              tableNames: ['not-for-pg'],
              databases,
              dbs: Object.fromEntries(
                Object.entries(dbs).map(([name, tableNames]) => [name, { status: 'ready', schemas: [], tableNames }])
              ),
            },
          },
        })
      );

    it('lists the tables of the login database of the PostgreSQL tree, not the SQLite list', () => {
      renderDetail('mock-pg-local');
      expect(schemaOf()).toBeUndefined();

      pgTree({ postgres: ['users', 'orders'], sales: ['invoices'] });

      expect(schemaOf()).toEqual({ users: [], orders: [] });
    });

    it('lists the tables of the database of the tab for PostgreSQL', () => {
      useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local', 'sales');
      renderDetail();
      pgTree({ postgres: ['users'], sales: ['invoices'] });
      expect(schemaOf()).toEqual({ invoices: [] });
    });

    it('is empty for a PostgreSQL database that is not open yet', () => {
      useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local', 'hr');
      renderDetail();
      pgTree({ postgres: ['users'] }, ['hr', 'postgres']);
      expect(schemaOf()).toBeUndefined();
    });

    it('has no schema without a profile', () => {
      renderDetail();
      expect(schemaOf()).toBeUndefined();
    });
  });

  it('falls back to the standard dialect when the chosen profile was deleted', () => {
    renderDetail('gone');
    expect(screen.getByTestId('editor')).toHaveAttribute('data-dialect', 'null');
  });

  describe('profile', () => {
    it('stores the profile picked in the dropdown on this tab', async () => {
      const user = userEvent.setup();
      renderDetail();

      await pickProfile(user, 'Staging PostgreSQL');

      expect(profileIdOfTab()).toBe('mock-pg-staging');
      expect(screen.getByTestId('editor')).toHaveAttribute('data-dialect', 'postgresql');
      expect(screen.getByRole('button', { name: 'Run SQL' })).toBeEnabled();
    });

    it('lists every profile by name', async () => {
      const user = userEvent.setup();
      renderDetail();
      await user.click(picker());
      const names = (await screen.findAllByRole('option', { hidden: true })).map(o => o.textContent);
      expect(names).toEqual(['Local PostgreSQL', 'Staging PostgreSQL']);
    });

    it('lists a SQLite profile loaded from the backend after the PostgreSQL ones', async () => {
      addSqlite();
      const user = userEvent.setup();
      renderDetail();
      await user.click(picker());
      const names = (await screen.findAllByRole('option', { hidden: true })).map(o => o.textContent);
      expect(names).toEqual(['Local PostgreSQL', 'Staging PostgreSQL', 'Local SQLite']);
    });
  });

  describe('connect', () => {
    it('connects a PostgreSQL profile through ConnectDb and toasts its name', async () => {
      callIPCMock.mockResolvedValue(true as never);
      renderDetail('mock-pg-local');
      await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
      expect(callIPCMock).toHaveBeenCalledWith(ConnectDb, [{ profileId: 'mock-pg-local' }]);
      await waitFor(() => expect(useDbProfileStore.getState().dbProfiles['mock-pg-local']?.isConnected).toBe(true));
      expect(toast.success).toHaveBeenCalledWith('Connected to Local PostgreSQL');
    });

    it('connects a SQLite profile through ConnectDb and toasts only on success', async () => {
      addSqlite();
      callIPCMock.mockResolvedValue(true as never);
      renderDetail('sqlite-1');

      await userEvent.click(screen.getByRole('button', { name: 'Connect' }));

      expect(callIPCMock).toHaveBeenCalledWith(ConnectDb, [{ profileId: 'sqlite-1' }]);
      await waitFor(() => expect(useDbProfileStore.getState().dbProfiles['sqlite-1']?.isConnected).toBe(true));
      expect(toast.success).toHaveBeenCalledWith('Connected to Local SQLite');
    });

    it('does not set the flag nor toast when the SQLite connect fails', async () => {
      addSqlite();
      callIPCMock.mockResolvedValue(null);
      renderDetail('sqlite-1');

      await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
      await flush();

      expect(useDbProfileStore.getState().dbProfiles['sqlite-1']?.isConnected).toBe(false);
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('disables Connect once connected', () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      renderDetail('mock-pg-local');
      expect(screen.getByRole('button', { name: 'Connect' })).toBeDisabled();
    });
  });

  describe('execute', () => {
    const executed = (sql: string, database = 'postgres') => [
      ExecuteSql,
      [{ profileId: 'mock-pg-local', tabId: tabId(), sql, database }],
      expect.anything(),
    ];

    beforeEach(() => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      callIPCMock.mockResolvedValue({ statements: [] } as never);
    });

    it('Run SQL runs the whole editor text with the chosen profile and its login database', async () => {
      renderDetail('mock-pg-local');
      await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
      await waitFor(() => expect(callIPCMock).toHaveBeenCalledWith(...executed('select 1')));
    });

    it('Run SQL runs on the database of the tab', async () => {
      useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local', 'sales');
      renderDetail();
      await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
      await waitFor(() => expect(callIPCMock).toHaveBeenCalledWith(...executed('select 1', 'sales')));
    });

    it('Run SQL passes an empty text when there is no editor view, so it warns instead of running', async () => {
      editor.mount = false;
      renderDetail('mock-pg-local');
      await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
      await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('There is no SQL to run.'));
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('Ctrl+E runs the whole text when nothing is selected', async () => {
      renderDetail('mock-pg-local');
      props().onExecute();
      await waitFor(() => expect(callIPCMock).toHaveBeenCalledWith(...executed('select 1')));
    });

    it('Ctrl+E runs only the selection', async () => {
      renderDetail('mock-pg-local');
      view().dispatch({ selection: { anchor: 7, head: 8 } });
      props().onExecute();
      await waitFor(() => expect(callIPCMock).toHaveBeenCalledWith(...executed('1')));
    });

    it('Ctrl+E does nothing without a view', () => {
      editor.mount = false;
      renderDetail('mock-pg-local');
      props().onExecute();
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('Ctrl+E without a profile warns to select one', async () => {
      renderDetail();
      props().onExecute();
      await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('Select a database profile first.'));
      expect(callIPCMock).not.toHaveBeenCalled();
    });
  });

  describe('database selector', () => {
    const SEP = '\u001f';
    const pickers = () => screen.getAllByRole('button').filter(b => b.getAttribute('aria-haspopup') === 'listbox');
    const seedPgTree = (databases: string[], dbs: string[] = ['postgres']) =>
      useDbTreeStore.setState({
        trees: {
          'mock-pg-local': {
            status: 'ready',
            provider: 'postgres',
            nodes: [],
            tableNames: [],
            databases,
            dbs: Object.fromEntries(dbs.map(name => [name, { status: 'ready', schemas: [], tableNames: [] }])),
          },
        },
      });
    const optionNames = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(pickers()[1]);
      const names = (await screen.findAllByRole('option', { hidden: true })).map(o => o.textContent);
      return names.filter(name => !name?.endsWith('PostgreSQL')); // the profile list stays in the DOM, hidden
    };
    const tabDatabase = () => useSqlTabStore.getState().tabList[tabId()].database;

    it('is not shown without a profile or for a SQLite profile', () => {
      addSqlite();
      const { unmount } = renderDetail();
      expect(pickers()).toHaveLength(1);
      unmount();

      renderDetail('sqlite-1');
      expect(pickers()).toHaveLength(1);
    });

    it.each([
      ['mysql', 'information_schema'],
      ['mariadb', 'information_schema'],
      ['sqlserver', 'master'],
    ] as const)('is shown for a %s profile with its default login database %s', (provider, database) => {
      useDbProfileStore.setState({
        dbProfiles: toProfileMap(pgProfile('net-1', { provider, name: 'Net', config: { host: 'h', port: 1 } })),
      });
      renderDetail('net-1');

      expect(pickers()).toHaveLength(2);
      expect(pickers()[1]).toHaveTextContent(database);
    });

    it('is shown for a PostgreSQL profile with the login database selected and as the only option before the list loads', async () => {
      renderDetail('mock-pg-local');

      expect(pickers()).toHaveLength(2);
      expect(pickers()[1]).toHaveTextContent('postgres');
      expect(await optionNames(userEvent.setup())).toEqual(['postgres']);
    });

    it('lists every database of the tree and shows the database of the tab', async () => {
      useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local', 'sales');
      seedPgTree(['app', 'postgres', 'sales'], ['postgres', 'sales']);
      renderDetail();

      expect(pickers()[1]).toHaveTextContent('sales');
      expect(await optionNames(userEvent.setup())).toEqual(['app', 'postgres', 'sales']);
    });

    it('picking a database stores it on the tab, drops the old backend connection and opens it on a connected profile', async () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      seedPgTree(['app', 'postgres', 'sales']);
      callIPCMock.mockResolvedValue(true as never);
      const user = userEvent.setup();
      renderDetail('mock-pg-local');

      await user.click(pickers()[1]);
      await user.click(await screen.findByRole('option', { name: 'sales', hidden: true }));

      expect(tabDatabase()).toBe('sales');
      expect(pickers()[1]).toHaveTextContent('sales');
      await waitFor(() =>
        expect(callIPCMock).toHaveBeenCalledWith(OpenDatabase, [{ profileId: 'mock-pg-local', database: 'sales' }], {
          signal: expect.any(AbortSignal),
          scope: `dbTree/load/mock-pg-local${SEP}sales`,
        })
      );
    });

    it('picking a database does not open it when the profile is not connected', async () => {
      seedPgTree(['app', 'postgres', 'sales']);
      const user = userEvent.setup();
      renderDetail('mock-pg-local');

      await user.click(pickers()[1]);
      await user.click(await screen.findByRole('option', { name: 'sales', hidden: true }));

      expect(tabDatabase()).toBe('sales');
      expect(callIPCMock).not.toHaveBeenCalledWith(OpenDatabase, expect.anything(), expect.anything());
    });

    it('picking the database already in use changes nothing', async () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      seedPgTree(['app', 'postgres']);
      const user = userEvent.setup();
      renderDetail('mock-pg-local');

      await user.click(pickers()[1]);
      await user.click(await screen.findByRole('option', { name: 'postgres', hidden: true }));

      expect(tabDatabase()).toBeNull();
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('detaches the running result when the database changes: no more rows are fetched', async () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      seedPgTree(['postgres', 'sales']);
      const open = { index: 0, sql: 'select 1', kind: 'rows', columns: ['a'], rows: [['1']], cursorId: 7, done: false };
      callIPCMock.mockResolvedValue({ statements: [open] } as never);
      const user = userEvent.setup();
      renderDetail('mock-pg-local');
      await user.click(screen.getByRole('button', { name: 'Run SQL' }));
      await waitFor(() => expect((result.props as { statements: unknown[] }).statements).toHaveLength(1));
      callIPCMock.mockClear();
      callIPCMock.mockResolvedValue(true as never);

      await user.click(pickers()[1]);
      await user.click(await screen.findByRole('option', { name: 'sales', hidden: true }));
      await act(async () => (result.props as { onLoadMore: () => void }).onLoadMore());

      expect(callIPCMock.mock.calls.filter(c => c[0] === FetchRows)).toHaveLength(0);
    });

    describe('picking a profile', () => {
      const node = (profileId: string, database: string) => `${profileId}${SEP}${database}${SEP}public`;

      it('takes the database of the node selected in the tree when it belongs to the profile', async () => {
        useDbTreeStore.setState({ selected: node('mock-pg-staging', 'sales') });
        const user = userEvent.setup();
        renderDetail();

        await pickProfile(user, 'Staging PostgreSQL');

        expect(profileIdOfTab()).toBe('mock-pg-staging');
        expect(tabDatabase()).toBe('sales');
        expect(pickers()[1]).toHaveTextContent('sales');
      });

      it.each([
        ['belongs to another profile', node('mock-pg-local', 'sales')],
        ['is not a database node (SQLite)', `mock-pg-staging${SEP}${SEP}main`],
        ['does not exist', null],
      ])('uses the login database when the selected node %s', async (_n, selected) => {
        useDbTreeStore.setState({ selected });
        const user = userEvent.setup();
        renderDetail();

        await pickProfile(user, 'Staging PostgreSQL');

        expect(tabDatabase()).toBeNull();
        expect(pickers()[1]).toHaveTextContent('postgres');
      });

      it('clears the database when the profile is cleared', () => {
        useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local', 'sales');
        renderDetail();
        act(() => useSqlTabStore.getState().clearProfile('mock-pg-local'));
        expect(tabDatabase()).toBeNull();
        expect(pickers()).toHaveLength(1);
      });

      it('picking the same profile with another selected database switches the database of the tab', async () => {
        useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local', 'sales');
        useDbTreeStore.setState({ selected: node('mock-pg-local', 'app') });
        const user = userEvent.setup();
        renderDetail();

        await pickProfile(user, 'Local PostgreSQL');

        expect(tabDatabase()).toBe('app');
      });
    });
  });

  describe('execute on a SQLite profile', () => {
    const statement = { index: 0, sql: 'select 1', kind: 'rows', columns: [], rows: [], cursorId: null, done: true };

    beforeEach(() => {
      addSqlite(true);
    });

    it('Run SQL sends the editor text to ExecuteSql with this tab, without a database', async () => {
      callIPCMock.mockResolvedValue({ statements: [statement] } as never);
      renderDetail('sqlite-1');

      await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));

      await waitFor(() =>
        expect(callIPCMock).toHaveBeenCalledWith(
          ExecuteSql,
          [{ profileId: 'sqlite-1', tabId: tabId(), sql: 'select 1' }],
          expect.anything()
        )
      );
      await waitFor(() => expect((result.props as { statements: unknown[] }).statements).toHaveLength(1));
    });

    it('Ctrl+E runs only the selection', async () => {
      callIPCMock.mockResolvedValue({ statements: [] } as never);
      renderDetail('sqlite-1');
      view().dispatch({ selection: { anchor: 7, head: 8 } });

      props().onExecute();

      await waitFor(() =>
        expect(callIPCMock).toHaveBeenCalledWith(
          ExecuteSql,
          [{ profileId: 'sqlite-1', tabId: tabId(), sql: '1' }],
          expect.anything()
        )
      );
      await flush();
    });

    it('shows Cancel while running and aborts the call without a toast', async () => {
      let signal: AbortSignal | undefined;
      callIPCMock.mockImplementation(((_b: unknown, _a: unknown, options: { signal: AbortSignal }) => {
        signal = options.signal;
        return new Promise(() => {});
      }) as never);
      renderDetail('sqlite-1');
      expect(screen.queryByRole('button', { name: 'Cancel execution' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Cancel execution' }));

      expect(signal?.aborted).toBe(true);
      expect(toast.error).not.toHaveBeenCalled();
    });

    describe('switching profile', () => {
      const open = {
        index: 0,
        sql: 'select 1',
        kind: 'rows',
        columns: ['a'],
        rows: [['1']],
        cursorId: 7,
        done: false,
      };
      const onLoadMore = () => (result.props as { onLoadMore: () => void }).onLoadMore();
      const fetchCalls = () => callIPCMock.mock.calls.filter(c => c[0] === FetchRows);

      const runOpen = async () => {
        callIPCMock.mockResolvedValue({ statements: [open] } as never);
        renderDetail('sqlite-1');
        await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
        await waitFor(() => expect((result.props as { statements: unknown[] }).statements).toHaveLength(1));
        callIPCMock.mockClear();
      };

      it('detaches when another profile is picked: no more rows are fetched, no toast', async () => {
        await runOpen();
        const user = userEvent.setup();

        await pickProfile(user, 'Local PostgreSQL');
        expect(profileIdOfTab()).toBe('mock-pg-local');
        await act(async () => onLoadMore());

        expect(fetchCalls()).toHaveLength(0);
        expect(toast.error).not.toHaveBeenCalled();
        expect(toast.warning).not.toHaveBeenCalled();
      });

      it('keeps the result and the cursor when the same profile is picked again', async () => {
        await runOpen();
        callIPCMock.mockResolvedValue({ rows: [['2']], done: true } as never);
        const user = userEvent.setup();

        await pickProfile(user, 'Local SQLite');
        await act(async () => onLoadMore());

        expect(profileIdOfTab()).toBe('sqlite-1');
        expect(fetchCalls()).toHaveLength(1);
        expect(fetchCalls()[0][1]).toEqual([{ tabId: tabId(), cursorId: 7, all: false }]);
        expect((result.props as { statements: unknown[] }).statements).toHaveLength(1);
      });
    });

    it('gives the result panel the run state', async () => {
      callIPCMock.mockResolvedValue({ statements: [statement] } as never);
      renderDetail('sqlite-1');
      expect(screen.getByTestId('result')).toBeInTheDocument();
      expect(result.props).toMatchObject({ statements: [], cancelled: false, running: false, loadingMore: false });

      await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));

      await waitFor(() => expect(result.props).toMatchObject({ statements: [statement], running: false }));
    });
  });

  describe('format (Ctrl+Q)', () => {
    it('does nothing without a view', async () => {
      editor.mount = false;
      renderDetail();
      await props().onFormat();
      expect(formatEditorSql).not.toHaveBeenCalled();
    });

    it('formats with the dialect of the chosen profile', async () => {
      vi.mocked(formatEditorSql).mockResolvedValue({ ok: true, scope: 'all' });
      addSqlite();
      renderDetail('sqlite-1');
      await props().onFormat();
      expect(formatEditorSql).toHaveBeenCalledWith(view(), 'sqlite');
    });

    it.each([
      ['the whole text', 'all', 'SQL formatted.'],
      ['the selection', 'selection', 'Selection formatted.'],
    ] as const)('toasts a success message after formatting %s', async (_n, scope, message) => {
      vi.mocked(formatEditorSql).mockResolvedValue({ ok: true, scope });
      renderDetail();
      await props().onFormat();
      expect(toast.success).toHaveBeenCalledWith(message);
    });

    it('toasts the error when the SQL cannot be formatted', async () => {
      vi.mocked(formatEditorSql).mockResolvedValue({ ok: false, message: 'bad syntax' });
      renderDetail();
      await props().onFormat();
      expect(toast.error).toHaveBeenCalledWith('Cannot format SQL: bad syntax');
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('stays silent when there is nothing to format', async () => {
      vi.mocked(formatEditorSql).mockResolvedValue(null);
      renderDetail();
      await props().onFormat();
      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  describe('find (Ctrl+F)', () => {
    const findBox = () => screen.queryByPlaceholderText('Find') as HTMLInputElement | null;

    it('is closed at first and opens on Ctrl+F', async () => {
      renderDetail();
      expect(findBox()).not.toBeInTheDocument();

      act(() => props().onFind());

      expect(findBox()).toBeInTheDocument();
      await flush();
      expect(findBox()).toHaveFocus();
    });

    it('uses a single-line selection as the search text', () => {
      renderDetail();
      view().dispatch({ selection: { anchor: 0, head: 6 } });
      act(() => props().onFind());
      expect(findBox()).toHaveValue('select');
    });

    it('escapes the selected text when regular expressions are on', async () => {
      const user = userEvent.setup();
      view().dispatch({ changes: { from: 0, to: 8, insert: 'count(*) a.b' }, selection: { anchor: 0, head: 8 } });
      renderDetail();
      act(() => props().onFind());
      await user.click(screen.getByRole('button', { name: 'Use regular expression' }));
      act(() => props().onFind());
      expect(findBox()).toHaveValue('count\\(\\*\\)');
    });

    it('keeps the selected text as is when regular expressions are off', () => {
      view().dispatch({ changes: { from: 0, to: 8, insert: 'count(*) a.b' }, selection: { anchor: 0, head: 8 } });
      renderDetail();
      act(() => props().onFind());
      expect(findBox()).toHaveValue('count(*)');
    });

    it('ignores a multi-line selection', () => {
      view().dispatch({ changes: { from: 0, to: 8, insert: 'a\nb' }, selection: { anchor: 0, head: 3 } });
      renderDetail();
      act(() => props().onFind());
      expect(findBox()).toHaveValue('');
    });

    it('ignores an empty selection and keeps the previous text', async () => {
      const user = userEvent.setup();
      renderDetail();
      act(() => props().onFind());
      await user.type(findBox()!, 'abc');
      view().dispatch({ selection: { anchor: 0 } });

      act(() => props().onFind());

      expect(findBox()).toHaveValue('abc');
    });

    it('opens without a view too', () => {
      editor.mount = false;
      renderDetail();
      act(() => props().onFind());
      expect(findBox()).toBeInTheDocument();
    });

    it('keeps the search text after closing and reopening', async () => {
      const user = userEvent.setup();
      renderDetail();
      act(() => props().onFind());
      await user.type(findBox()!, 'sel');

      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(findBox()).not.toBeInTheDocument();

      act(() => props().onFind());
      expect(findBox()).toHaveValue('sel');
    });

    it('shows the Replace box straight away (no find-only mode) and Replace all replaces in the editor', async () => {
      const user = userEvent.setup();
      renderDetail();
      act(() => props().onFind());
      await user.type(findBox()!, 'select');

      await user.type(screen.getByPlaceholderText('Replace with'), 'SELECT');
      await user.click(screen.getByRole('button', { name: 'Replace all' }));

      expect(view().state.doc.toString()).toBe('SELECT 1');
    });

    it('keeps the search options after closing and reopening the panel', async () => {
      const user = userEvent.setup();
      renderDetail();
      act(() => props().onFind());
      await user.click(screen.getByRole('button', { name: 'Match case' }));
      await user.click(screen.getByRole('button', { name: 'Use regular expression' }));

      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      act(() => props().onFind());

      expect(screen.getByRole('button', { name: 'Match case' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Match whole word' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('button', { name: 'Use regular expression' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('applies the search options to Replace all in the editor', async () => {
      const user = userEvent.setup();
      renderDetail();
      act(() => props().onFind());
      await user.click(screen.getByRole('button', { name: 'Use regular expression' }));
      await user.type(findBox()!, 'SEL(E)CT');
      await user.type(screen.getByPlaceholderText('Replace with'), 'x$1');
      await user.click(screen.getByRole('button', { name: 'Replace all' }));
      expect(view().state.doc.toString()).toBe('xe 1');
    });

    it('refreshes the shown counter 120 ms after the editor reports a document change', async () => {
      const user = userEvent.setup();
      renderDetail();
      act(() => props().onFind());
      await user.type(findBox()!, 'select');
      await user.click(screen.getByRole('button', { name: 'Find' }));
      expect(screen.getByText('1/1')).toBeInTheDocument();

      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
      act(() => {
        view().dispatch({ changes: { from: view().state.doc.length, insert: ' select' } });
        props().onDocChange();
      });
      expect(screen.getByText('1/1')).toBeInTheDocument();
      await act(async () => {
        vi.advanceTimersByTime(120);
      });

      expect(screen.getByText('1/2')).toBeInTheDocument();
    });

    it('ignores document changes while the panel is closed or after it was closed', async () => {
      const user = userEvent.setup();
      renderDetail();
      expect(() => act(() => props().onDocChange())).not.toThrow();

      act(() => props().onFind());
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(() => act(() => props().onDocChange())).not.toThrow();
    });
  });

  describe('MongoDB and Redis profiles', () => {
    const useNet = (provider: 'mongodb' | 'redis', database = '') =>
      useDbProfileStore.setState({
        dbProfiles: toProfileMap(
          pgProfile('nosql', { provider, name: 'NoSQL', isConnected: true, config: { host: 'h', port: 1, database } })
        ),
      });
    const seedTree = (provider: 'mongodb' | 'redis', databases: string[]) =>
      useDbTreeStore.setState({
        trees: { nosql: { status: 'ready', provider, nodes: [], tableNames: [], databases, dbs: {} } },
      });
    const pickers = () => screen.getAllByRole('button').filter(b => b.getAttribute('aria-haspopup') === 'listbox');

    it.each(['mongodb', 'redis'] as const)('gives the editor no SQL dialect for %s', provider => {
      useNet(provider);
      renderDetail('nosql');
      expect(screen.getByTestId('editor')).toHaveAttribute('data-dialect', 'null');
    });

    it.each(['mongodb', 'redis'] as const)('does not format with Ctrl+Q for %s', async provider => {
      useNet(provider);
      renderDetail('nosql');
      await props().onFormat();
      expect(formatEditorSql).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('still formats with Ctrl+Q for a PostgreSQL profile', async () => {
      vi.mocked(formatEditorSql).mockResolvedValue({ ok: true, scope: 'all' });
      renderDetail('mock-pg-local');
      await props().onFormat();
      expect(formatEditorSql).toHaveBeenCalledWith(view(), 'postgresql');
    });

    it('shows the MongoDB database by its own name', () => {
      useNet('mongodb');
      renderDetail('nosql');
      expect(pickers()[1]).toHaveTextContent('admin');
    });

    it('shows Redis databases as dbN, defaults to db0 and runs on the chosen number', async () => {
      useNet('redis');
      seedTree('redis', ['0', '3']);
      renderDetail('nosql');
      const user = userEvent.setup();

      expect(pickers()[1]).toHaveTextContent('db0');
      await user.click(pickers()[1]);
      const options = (await screen.findAllByRole('option', { hidden: true })).map(o => o.textContent);
      expect(options).toEqual(expect.arrayContaining(['db0', 'db3']));

      await user.click(await screen.findByRole('option', { name: 'db3', hidden: true }));
      expect(useSqlTabStore.getState().tabList[tabId()].database).toBe('3');
      expect(pickers()[1]).toHaveTextContent('db3');
    });

    it('falls back to the login database as the only option before the Redis list loads', async () => {
      useNet('redis', '5');
      renderDetail('nosql');
      expect(pickers()[1]).toHaveTextContent('db5');
    });

    it.each([
      ['mongodb', 'mongodb'],
      ['redis', 'redis'],
      ['postgres', 'mock-pg-local'],
    ] as const)('gives the result panel the %s provider', (provider, id) => {
      if (provider !== 'postgres') useNet(provider);
      renderDetail(provider === 'postgres' ? id : 'nosql');
      expect((result.props as { provider: string }).provider).toBe(provider);
    });

    it('gives the result panel no provider before a profile is chosen', () => {
      renderDetail();
      expect((result.props as { provider?: string | null }).provider ?? null).toBeNull();
    });
  });
});
