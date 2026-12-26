import { CompletionContext, type CompletionResult, type CompletionSource } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CancelDbRequest,
  ConnectDb,
  ExecuteSql,
  FetchRows,
  GetSchemaTree,
  ListDatabases,
  OpenDatabase,
} from '@wails/S3Browser/internal/handlers/dbhandler';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import SqlTabDetail from '@/pages/sql/components/SqlTabDetail';
import DbProfileModal from '@/pages/sql/modals/dbProfile/DbProfileModal';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlHintStore } from '@/pages/sql/stores/sqlHintStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { formatEditorSql } from '@/pages/sql/utils/sqlFormat';
import { createView } from '@/test/_helpers/codemirror';
import { pgProfile, sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { statement } from '@/test/_helpers/sqlStatement';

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
vi.mock('@/pages/sql/modals/dbProfile/DbProfileModal', () => ({ default: { show: vi.fn() } }));
vi.mock('@/pages/sql/utils/sqlFormat', () => ({ formatEditorSql: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  ConnectDb: vi.fn(),
  CloseDbTab: vi.fn(),
  CancelDbRequest: vi.fn(),
  ExecuteSql: vi.fn(),
  FetchRows: vi.fn(),
  GetAllDbProfile: vi.fn(),
  OpenDatabase: vi.fn(),
  GetSchemaMetadata: vi.fn(),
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
const modalMock = vi.mocked(DbProfileModal.show);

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
const ensureHints = vi.fn();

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
    useSqlHintStore.getState().reset();
    // Việc nạp metadata được kiểm riêng ở sqlHintStore.test.ts; ở đây chỉ kiểm khi nào tab yêu cầu nạp.
    ensureHints.mockReset().mockResolvedValue(undefined);
    useSqlHintStore.setState({ ensureHints });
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
    const editorProps = () => editor.props as { schema: unknown; defaultSchema: unknown; mode: unknown };
    const meta = (...tables: string[]) => ({
      schemas: [{ name: 'main', tables: tables.map(name => ({ name, view: false, columns: [] })) }],
      commands: [],
    });
    const setHint = (key: string, value: unknown) =>
      act(() =>
        useSqlHintStore.setState({
          hints: { [key]: { status: 'ready', meta: Object.freeze(value) as never } },
        })
      );

    it('has only keywords for SQLite until its metadata is loaded', () => {
      addSqlite(true);
      renderDetail('sqlite-1');
      expect(editorProps().schema).toBeUndefined();
      expect(editorProps().defaultSchema).toBeUndefined();
      expect(editorProps().mode).toBe('sql');
    });

    it('gives the editor the namespace and default schema built from the hint store, and follows a reload', () => {
      addSqlite(true);
      renderDetail('sqlite-1');

      setHint('sqlite-1|', meta('users'));
      expect(editorProps().schema).toMatchObject({ main: { children: { users: { children: [] } } } });
      expect(editorProps().defaultSchema).toBe('main');
      const first = editorProps().schema;

      setHint('sqlite-1|', meta('orders'));
      expect(editorProps().schema).not.toBe(first);
      expect(editorProps().schema).toMatchObject({ main: { children: { orders: {} } } });
    });

    it('is empty again when the hint entry is invalidated', () => {
      addSqlite(true);
      renderDetail('sqlite-1');
      setHint('sqlite-1|', meta('users'));

      act(() => useSqlHintStore.getState().invalidateHints('sqlite-1'));

      expect(editorProps().schema).toBeUndefined();
    });

    it('uses the hints of the login database for PostgreSQL, with the public default schema', () => {
      useDbProfileStore.setState(state => ({
        dbProfiles: {
          ...state.dbProfiles,
          'mock-pg-local': { ...state.dbProfiles['mock-pg-local'], isConnected: true },
        },
      }));
      renderDetail('mock-pg-local');
      expect(editorProps().schema).toBeUndefined();

      setHint('mock-pg-local|postgres', meta('users'));

      expect(editorProps().schema).toMatchObject({ main: { children: { users: {} } } });
      expect(editorProps().defaultSchema).toBe('public');
    });

    it('uses the hints of the database of the tab for PostgreSQL', () => {
      useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local', 'sales');
      renderDetail();
      act(() =>
        useSqlHintStore.setState({
          hints: {
            'mock-pg-local|postgres': { status: 'ready', meta: meta('users') as never },
            'mock-pg-local|sales': { status: 'ready', meta: meta('invoices') as never },
          },
        })
      );
      expect(editorProps().schema).toMatchObject({ main: { children: { invoices: {} } } });
    });

    it('has no schema without a profile and does not request metadata', () => {
      renderDetail();
      expect(editorProps().schema).toBeUndefined();
      expect(ensureHints).not.toHaveBeenCalled();
    });

    it('does not use the hints of a loading or failed entry', () => {
      addSqlite(true);
      renderDetail('sqlite-1');
      act(() => useSqlHintStore.setState({ hints: { 'sqlite-1|': { status: 'loading', meta: null } } }));
      expect(editorProps().schema).toBeUndefined();
      act(() => useSqlHintStore.setState({ hints: { 'sqlite-1|': { status: 'error', meta: null } } }));
      expect(editorProps().schema).toBeUndefined();
    });

    it('ignores a tree that is not ready', () => {
      addSqlite(true);
      renderDetail('sqlite-1');
      act(() =>
        useDbTreeStore.setState({
          trees: { 'sqlite-1': { status: 'loading', provider: 'sqlite', nodes: [], databases: [], dbs: {} } },
        })
      );
      expect(ensureHints).not.toHaveBeenCalled();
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
      expect(screen.getByRole('button', { name: 'Run SQL' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Connect' })).toBeEnabled();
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
    it('connects a PostgreSQL profile with a saved password through ConnectDb and toasts its name', async () => {
      useDbProfileStore.setState(state => ({
        dbProfiles: { ...state.dbProfiles, 'mock-pg-local': { ...state.dbProfiles['mock-pg-local'], hasSecret: true } },
      }));
      callIPCMock.mockResolvedValue(true as never);
      renderDetail('mock-pg-local');
      await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
      expect(callIPCMock).toHaveBeenCalledWith(ConnectDb, [{ profileId: 'mock-pg-local' }]);
      await waitFor(() => expect(useDbProfileStore.getState().dbProfiles['mock-pg-local']?.isConnected).toBe(true));
      expect(toast.success).toHaveBeenCalledWith('Connected to Local PostgreSQL');
      expect(modalMock).not.toHaveBeenCalled();
    });

    it('opens the connect modal instead of calling ConnectDb for a network profile without a saved password', async () => {
      modalMock.mockResolvedValue(false);
      renderDetail('mock-pg-local');
      await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
      await waitFor(() =>
        expect(modalMock).toHaveBeenCalledWith({
          profile: expect.objectContaining({ id: 'mock-pg-local' }),
          mode: 'connect',
        })
      );
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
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
      [{ profileId: 'mock-pg-local', tabId: tabId(), sql, database, requestId: expect.any(String) }],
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

    it('Run SQL runs only the selection, like Ctrl+E', async () => {
      renderDetail('mock-pg-local');
      view().dispatch({ selection: { anchor: 7, head: 8 } });
      await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
      await waitFor(() => expect(callIPCMock).toHaveBeenCalledWith(...executed('1')));
      expect(callIPCMock).toHaveBeenCalledTimes(1);
    });

    it('Run SQL does nothing when there is no editor view', async () => {
      editor.mount = false;
      renderDetail('mock-pg-local');
      await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
      await flush();
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(toast.warning).not.toHaveBeenCalled();
    });

    describe('profile that is not connected', () => {
      beforeEach(() => {
        useDbProfileStore.getState().setConnected('mock-pg-local', false);
      });

      it('locks Run SQL until the profile is connected', () => {
        renderDetail('mock-pg-local');
        expect(screen.getByRole('button', { name: 'Run SQL' })).toBeDisabled();

        act(() => useDbProfileStore.getState().setConnected('mock-pg-local', true));

        expect(screen.getByRole('button', { name: 'Run SQL' })).toBeEnabled();
      });

      it('Ctrl+E only warns once: no connect modal, no backend call', async () => {
        modalMock.mockResolvedValue(true);
        renderDetail('mock-pg-local');

        await act(async () => props().onExecute());

        expect(toast.warning).toHaveBeenCalledTimes(1);
        expect(toast.warning).toHaveBeenCalledWith('Profile Local PostgreSQL is not connected. Connect it first.');
        expect(modalMock).not.toHaveBeenCalled();
        expect(callIPCMock).not.toHaveBeenCalled();
      });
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
            databases,
            dbs: Object.fromEntries(dbs.map(name => [name, { status: 'ready', schemas: [] }])),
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
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      renderDetail('mock-pg-local');

      expect(pickers()).toHaveLength(2);
      expect(pickers()[1]).toHaveTextContent('postgres');
      expect(await optionNames(userEvent.setup())).toEqual(['postgres']);
    });

    it('lists every database of the tree and shows the database of the tab', async () => {
      useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local', 'sales');
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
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

    it('locks the database picker while the profile is not connected', () => {
      seedPgTree(['app', 'postgres', 'sales']);
      renderDetail('mock-pg-local');

      expect(pickers()[1]).toBeDisabled();
      expect(pickers()[0]).toBeEnabled();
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
          [{ profileId: 'sqlite-1', tabId: tabId(), sql: 'select 1', requestId: expect.any(String) }],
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
          [{ profileId: 'sqlite-1', tabId: tabId(), sql: '1', requestId: expect.any(String) }],
          expect.anything()
        )
      );
      await flush();
    });

    it('F17 step 10: Cancel asks native to stop and shows "Canceling..." until the result arrives', async () => {
      let finish: (v: unknown) => void = () => {};
      callIPCMock.mockImplementation(((binding: unknown) =>
        binding === CancelDbRequest ? Promise.resolve(true) : new Promise(r => (finish = r))) as never);
      renderDetail('sqlite-1');
      expect(screen.queryByRole('button', { name: 'Cancel execution' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Cancel execution' }));

      const argsOf = (binding: unknown) => callIPCMock.mock.calls.find(c => c[0] === binding)?.[1] as unknown[];
      const run = argsOf(ExecuteSql)[0] as { requestId: string };
      expect(argsOf(CancelDbRequest)).toEqual([{ requestId: run.requestId }]);
      expect(screen.getByRole('button', { name: 'Canceling...' })).toBeDisabled();

      await act(async () => finish({ statements: [] }));

      expect(screen.queryByRole('button', { name: /Cancel execution|Canceling/ })).not.toBeInTheDocument();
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
        expect(fetchCalls()[0][1]).toEqual([
          { tabId: tabId(), cursorId: 7, all: false, requestId: expect.any(String) },
        ]);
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
        trees: { nosql: { status: 'ready', provider, nodes: [], databases, dbs: {} } },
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
  describe('editor hints', () => {
    const realInvalidate = useSqlHintStore.getState().invalidateHints;
    const realOpen = useDbTreeStore.getState().openDatabase;
    const invalidateHints = vi.fn();
    const openDatabase = vi.fn();
    const completionOf = (doc: string) =>
      (editor.props as { completionSource: CompletionSource }).completionSource(
        new CompletionContext(EditorState.create({ doc }), doc.length, true)
      ) as CompletionResult | null;
    const labels = (doc: string) => (completionOf(doc)?.options ?? []).map(o => o.label);
    const seedTree = (id: string, provider: 'sqlite' | 'postgres', dbs: Record<string, 'loading' | 'ready'> = {}) =>
      act(() =>
        useDbTreeStore.setState({
          trees: {
            [id]: {
              status: 'ready',
              provider,
              nodes: [],
              databases: ['postgres', 'sales'],
              dbs: Object.fromEntries(Object.entries(dbs).map(([name, status]) => [name, { status, schemas: [] }])),
            },
          },
        })
      );

    beforeEach(() => {
      invalidateHints.mockReset();
      openDatabase.mockReset().mockResolvedValue(undefined);
      useSqlHintStore.setState({ invalidateHints });
      useDbTreeStore.setState({ openDatabase });
    });

    afterEach(() => {
      useSqlHintStore.setState({ invalidateHints: realInvalidate });
      useDbTreeStore.setState({ openDatabase: realOpen });
    });

    it('requests the hints of a connected SQLite profile once its tree is ready', () => {
      addSqlite(true);
      renderDetail('sqlite-1');
      expect(ensureHints).not.toHaveBeenCalled();

      seedTree('sqlite-1', 'sqlite');

      expect(ensureHints).toHaveBeenCalledTimes(1);
      expect(ensureHints).toHaveBeenCalledWith('sqlite-1', 'sqlite', null);
      expect(openDatabase).not.toHaveBeenCalled();
    });

    it('does not request hints or open a database for a profile that is not connected', () => {
      addSqlite(false);
      renderDetail('sqlite-1');
      seedTree('sqlite-1', 'sqlite');
      expect(ensureHints).not.toHaveBeenCalled();
      expect(openDatabase).not.toHaveBeenCalled();
    });

    it('does not request hints again once an entry exists', () => {
      addSqlite(true);
      act(() => useSqlHintStore.setState({ hints: { 'sqlite-1|': { status: 'error', meta: null } } }));
      renderDetail('sqlite-1');
      seedTree('sqlite-1', 'sqlite');
      expect(ensureHints).not.toHaveBeenCalled();
    });

    it('requests the hints of the database of the tab when it is ready', () => {
      useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local', 'sales');
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      renderDetail();
      seedTree('mock-pg-local', 'postgres', { sales: 'ready' });
      expect(ensureHints).toHaveBeenCalledWith('mock-pg-local', 'postgres', 'sales');
      expect(openDatabase).not.toHaveBeenCalled();
    });

    it('waits while the database is loading', () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      renderDetail('mock-pg-local');
      seedTree('mock-pg-local', 'postgres', { postgres: 'loading' });
      expect(ensureHints).not.toHaveBeenCalled();
      expect(openDatabase).not.toHaveBeenCalled();
    });

    it('opens its closed database exactly once, and not again after a failed open or a tree reload', () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      renderDetail('mock-pg-local');

      seedTree('mock-pg-local', 'postgres');
      expect(openDatabase).toHaveBeenCalledTimes(1);
      expect(openDatabase).toHaveBeenCalledWith('mock-pg-local', 'postgres');

      // The open failed (database stays closed) and the tree is refreshed: no retry.
      act(() =>
        useDbTreeStore.setState({
          trees: {
            'mock-pg-local': { status: 'loading', provider: 'postgres', nodes: [], databases: [], dbs: {} },
          },
        })
      );
      seedTree('mock-pg-local', 'postgres');
      expect(openDatabase).toHaveBeenCalledTimes(1);
    });

    it('does not reopen a database the user closed on the tree', () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      renderDetail('mock-pg-local');
      seedTree('mock-pg-local', 'postgres', { postgres: 'ready' });
      expect(ensureHints).toHaveBeenCalledTimes(1);

      seedTree('mock-pg-local', 'postgres');

      expect(openDatabase).not.toHaveBeenCalled();
    });

    it('opens the database again after disconnecting and reconnecting', () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      renderDetail('mock-pg-local');
      seedTree('mock-pg-local', 'postgres');
      expect(openDatabase).toHaveBeenCalledTimes(1);

      act(() => useDbProfileStore.getState().setConnected('mock-pg-local', false));
      act(() => useDbProfileStore.getState().setConnected('mock-pg-local', true));

      expect(openDatabase).toHaveBeenCalledTimes(2);
    });

    it('does nothing without a profile', () => {
      renderDetail();
      expect(ensureHints).not.toHaveBeenCalled();
      expect(openDatabase).not.toHaveBeenCalled();
    });

    describe('after a run', () => {
      const run = async (profile: string, sql: string, over: Record<string, unknown> = {}) => {
        callIPCMock.mockResolvedValue({ statements: [statement({ sql, ...over })] } as never);
        renderDetail(profile);
        await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
        await waitFor(() => expect((result.props as { statements: unknown[] }).statements).toHaveLength(1));
      };

      beforeEach(() => addSqlite(true));

      it.each([['CREATE TABLE t2 (a int)'], ['  -- note\n drop table t2']])(
        'invalidates the hints of the database after a schema change: %s',
        async sql => {
          await run('sqlite-1', sql);
          expect(invalidateHints).toHaveBeenCalledTimes(1);
          expect(invalidateHints).toHaveBeenCalledWith('sqlite-1', null);
        }
      );

      it('keeps the hints after a statement that does not change the schema', async () => {
        await run('sqlite-1', 'select 1');
        expect(invalidateHints).not.toHaveBeenCalled();
      });

      it('keeps the hints when the schema change failed', async () => {
        await run('sqlite-1', 'create table t2 (a int)', { error: 'boom' });
        expect(invalidateHints).not.toHaveBeenCalled();
      });

      it('does not invalidate when the profile no longer exists after the run', async () => {
        callIPCMock.mockImplementation((async () => {
          useDbProfileStore.setState({ dbProfiles: {} });
          return { statements: [statement({ sql: 'create table t (a int)' })] };
        }) as never);
        renderDetail('sqlite-1');
        await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
        await waitFor(() => expect((result.props as { statements: unknown[] }).statements).toHaveLength(1));
        expect(invalidateHints).not.toHaveBeenCalled();
      });
    });

    describe('MongoDB', () => {
      const meta = { schemas: [{ name: 'app', tables: [{ name: 'users', view: false, columns: [] }] }], commands: [] };
      const setup = (hint?: unknown) => {
        useDbProfileStore.setState({
          dbProfiles: toProfileMap(
            pgProfile('nosql', {
              provider: 'mongodb',
              name: 'Mongo',
              isConnected: true,
              config: { host: 'h', port: 1 },
            })
          ),
        });
        if (hint) useSqlHintStore.setState({ hints: { 'nosql|admin': { status: 'ready', meta: hint as never } } });
        renderDetail('nosql');
      };

      it('uses the mongodb mode with collections from the hints', () => {
        setup(meta);
        expect((editor.props as { mode: string }).mode).toBe('mongodb');
        expect((editor.props as { schema: unknown }).schema).toBeUndefined();
        expect(labels('db.')).toContain('users');
      });

      it('suggests no collection until the hints are loaded', () => {
        setup();
        expect(labels('db.')).not.toContain('users');
        expect(labels('db.')).toContain('getCollection');
      });
    });

    describe('Redis', () => {
      const setup = (hint?: unknown) => {
        useDbProfileStore.setState({
          dbProfiles: toProfileMap(
            pgProfile('nosql', { provider: 'redis', name: 'Redis', isConnected: true, config: { host: 'h', port: 1 } })
          ),
        });
        if (hint) useSqlHintStore.setState({ hints: { 'nosql|': { status: 'ready', meta: hint as never } } });
        renderDetail('nosql');
      };

      it('uses the redis mode with the fixed command list until the server list is loaded', () => {
        setup();
        expect((editor.props as { mode: string }).mode).toBe('redis');
        expect(labels('HS')).toContain('HSET');
      });

      it('uses the commands the server returned', () => {
        setup({ schemas: [], commands: [{ name: 'FOO', syntax: 'FOO key', summary: 's', group: 'g' }] });
        expect(labels('F')).toEqual(['FOO']);
      });
    });
  });
  describe('auto open after a failed open (B1, RG-F12-06)', () => {
    const realOpen = useDbTreeStore.getState().openDatabase;
    const pickers = () => screen.getAllByRole('button').filter(b => b.getAttribute('aria-haspopup') === 'listbox');
    const seedTree = (dbs: Record<string, 'loading' | 'ready'>) =>
      act(() =>
        useDbTreeStore.setState({
          trees: {
            'mock-pg-local': {
              status: 'ready',
              provider: 'postgres',
              nodes: [],
              databases: ['postgres', 'sales'],
              dbs: Object.fromEntries(Object.entries(dbs).map(([name, status]) => [name, { status, schemas: [] }])),
            },
          },
        })
      );
    const opens = (database: string) =>
      callIPCMock.mock.calls.filter(
        ([binding, args]) => binding === OpenDatabase && (args as { database?: string }[])[0]?.database === database
      );

    afterEach(() => useDbTreeStore.setState({ openDatabase: realOpen }));

    it('opens a database picked in the combobox once even when the open fails (no second call, no second toast)', async () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      callIPCMock.mockImplementation((async (binding: unknown) => (binding === OpenDatabase ? null : true)) as never);
      seedTree({ postgres: 'ready' });
      renderDetail('mock-pg-local');
      await flush();
      const user = userEvent.setup();

      await user.click(pickers()[1]);
      await user.click(await screen.findByRole('option', { name: 'sales', hidden: true }));

      await waitFor(() => expect(opens('sales')).toHaveLength(1));
      await waitFor(() => expect(useDbTreeStore.getState().trees['mock-pg-local']?.dbs.sales).toBeUndefined());
      await flush();
      expect(useSqlTabStore.getState().tabList[tabId()].database).toBe('sales');
      expect(opens('sales')).toHaveLength(1);
      expect(opens('postgres')).toHaveLength(0);
    });

    it('does not open a database that went from loading to closed without ever being ready', async () => {
      const openDatabase = vi.fn().mockResolvedValue(true);
      useDbTreeStore.setState({ openDatabase });
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      renderDetail('mock-pg-local');
      seedTree({ postgres: 'loading' });

      seedTree({});

      expect(openDatabase).not.toHaveBeenCalled();
    });
  });

  describe('result paging does not invalidate the hints again (F12 T1)', () => {
    it('keeps one invalidation after a DDL run when more rows are loaded', async () => {
      const realInvalidate = useSqlHintStore.getState().invalidateHints;
      const invalidateHints = vi.fn();
      useSqlHintStore.setState({ invalidateHints });
      addSqlite(true);
      const statements = [
        statement({ index: 0, sql: 'create table t2 (a int)', columns: [], rows: [], kind: 'ddl' }),
        statement({ index: 1, sql: 'select a from t2', cursorId: 7, done: false }),
      ];
      callIPCMock.mockResolvedValue({ statements } as never);
      renderDetail('sqlite-1');
      await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
      await waitFor(() => expect((result.props as { statements: unknown[] }).statements).toHaveLength(2));
      expect(invalidateHints).toHaveBeenCalledTimes(1);
      const before = (result.props as { statements: unknown[] }).statements;

      callIPCMock.mockResolvedValue({ rows: [['2']], done: true } as never);
      await act(async () => (result.props as { onLoadMore: () => void }).onLoadMore());

      expect(callIPCMock.mock.calls.some(c => c[0] === FetchRows)).toBe(true);
      expect((result.props as { statements: unknown[] }).statements).not.toBe(before);
      expect(invalidateHints).toHaveBeenCalledTimes(1);
      useSqlHintStore.setState({ invalidateHints: realInvalidate });
    });
  });

  describe('database the user closed on the tree (RG-F12-04)', () => {
    it('stays closed after closeDatabase and a tree refresh: OpenDatabase is not called again', async () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local', 'demo');
      callIPCMock.mockImplementation((async (binding: unknown) => {
        if (binding === ListDatabases) return { databases: ['demo', 'postgres'] };
        if (binding === GetSchemaTree) return { schemas: [] };
        return true;
      }) as never);
      const opened = () =>
        callIPCMock.mock.calls.filter(
          ([binding, args]) => binding === OpenDatabase && (args as { database?: string }[])[0]?.database === 'demo'
        );
      act(() =>
        useDbTreeStore.setState({
          trees: {
            'mock-pg-local': {
              status: 'ready',
              provider: 'postgres',
              nodes: [],
              databases: ['demo', 'postgres'],
              dbs: { demo: { status: 'ready', schemas: [] } },
            },
          },
        })
      );
      renderDetail();
      await flush();
      expect(opened()).toHaveLength(0);

      await act(async () => {
        expect(await useDbTreeStore.getState().closeDatabase('mock-pg-local', 'demo')).toBe(true);
      });
      expect(useDbTreeStore.getState().trees['mock-pg-local']?.dbs.demo).toBeUndefined();
      await act(async () => {
        await useDbTreeStore.getState().refreshProfile('mock-pg-local');
      });

      expect(useDbTreeStore.getState().trees['mock-pg-local']?.dbs.demo).toBeUndefined();
      expect(opened()).toHaveLength(0);
    });
  });
});
