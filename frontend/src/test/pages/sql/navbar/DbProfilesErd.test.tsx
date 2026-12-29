import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HasErdRust, OpenErd, OpenErdRust } from '@wails/S3Browser/internal/handlers/dbhandler';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import DbProfiles from '@/pages/sql/navbar/DbProfiles';
import { type DbProfile, useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { buildDatabaseNodes, buildTreeNodes, databaseNodeValue } from '@/pages/sql/utils/dbObjectSource';
import { pgProfile, sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// jsdom không có layout nên render mọi hàng.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: {
    count: number;
    getItemKey: (i: number) => string;
    estimateSize: (i: number) => number;
  }) => {
    const sizes = Array.from({ length: options.count }, (_, index) => options.estimateSize(index));
    return {
      measure: () => {},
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
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  OpenErd: vi.fn(),
  HasErdRust: vi.fn(),
  OpenErdRust: vi.fn(),
  CloseDatabase: vi.fn(),
  OpenDatabase: vi.fn(),
  ListDatabases: vi.fn(),
  ConnectDb: vi.fn(),
  DeleteDbProfileById: vi.fn(),
  DisconnectDb: vi.fn(),
  CloseDbTab: vi.fn(),
  GetSchemaTree: vi.fn(),
  GetAllDbProfile: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn() } }));
vi.mock('@/components/modals/confirm/ConfirmModal', () => ({ default: { show: vi.fn() } }));
vi.mock('@/pages/sql/modals/dbProfile/DbProfileModal', () => ({ default: { show: vi.fn() } }));

type Provider = NonNullable<Parameters<typeof buildDatabaseNodes>[3]>;
const callIPCMock = vi.mocked(callIPC);
const schemaOf = (name: string) => ({ name, tables: ['orders'], views: [], indexes: [], triggers: [] });
const VIEW_ERD = 'View ERD';
const VIEW_ERD_RUST = 'View ERD (Rust)';

/** `callIPC`: `HasErdRust` trả theo `answer`, mọi lời gọi khác trả `true`. */
const answerHasErdRust = (answer: () => unknown) =>
  callIPCMock.mockImplementation((async (binding: unknown) => (binding === HasErdRust ? answer() : true)) as never);
const hasErdRustCalls = () => callIPCMock.mock.calls.filter(([binding]) => (binding as unknown) === HasErdRust).length;

const profile = (id: string, provider: DbProfile['provider'], extra: Partial<DbProfile> = {}): DbProfile =>
  provider === 'sqlite' ? sqliteProfile(id, extra) : pgProfile(id, { provider, ...extra });

/** Hồ sơ đã kết nối với cây nhiều database: `status` của database `db`, các schema của nó mở sẵn. */
function seedDatabaseTree(
  id: string,
  provider: Provider,
  db: string,
  status: 'ready' | 'loading' | 'closed',
  schemas = [schemaOf('public')]
) {
  const databases = [db];
  const dbs = status === 'closed' ? {} : { [db]: { status, schemas: status === 'ready' ? schemas : [] } };
  useDbTreeStore.setState({
    opened: { [id]: true },
    trees: {
      [id]: {
        status: 'ready',
        provider,
        nodes: buildDatabaseNodes(id, databases, dbs as never, provider),
        databases,
        dbs: dbs as never,
      },
    },
    expanded: { [databaseNodeValue(id, db)]: true },
    selected: null,
  });
}

const flush = () => act(async () => {});
const textOf = (label: string) => screen.getByText(label);
const menu = async (target: HTMLElement) => {
  fireEvent.contextMenu(target);
  return (await screen.findAllByRole('menuitem')).map(i => i.textContent);
};
const useProfile = (p: DbProfile) => {
  useDbProfileStore.setState({ dbProfiles: toProfileMap(p) });
  useDbProfileStore.getState().setConnected(p.id, true);
};

describe('DbProfiles: View ERD', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useDbProfileStore.getState().reset();
    useDbTreeStore.getState().reset();
    useSqlTabStore.getState().reset();
    answerHasErdRust(() => false);
  });

  describe('on a schema node', () => {
    it('is the only item of a PostgreSQL schema, and opens the diagram of that database and schema', async () => {
      useProfile(profile('pg', 'postgres', { name: 'Local PG' }));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready');
      renderWithProviders(<DbProfiles />);

      expect(await menu(textOf('public'))).toEqual([VIEW_ERD]);
      await userEvent.click(screen.getByRole('menuitem', { name: VIEW_ERD }));

      expect(callIPCMock).toHaveBeenCalledWith(OpenErd, [
        {
          request: {
            profileId: 'pg',
            profileName: 'Local PG',
            provider: 'postgres',
            database: 'app',
            schema: 'public',
          },
          dark: false,
        },
      ]);
      await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
    });

    it.each(['postgres', 'sqlserver'] as const)('is offered for a %s schema', async provider => {
      useProfile(profile('s', provider));
      seedDatabaseTree('s', provider, 'app', 'ready', [schemaOf('dbo')]);
      renderWithProviders(<DbProfiles />);

      expect(await menu(textOf('dbo'))).toEqual([VIEW_ERD]);
      await userEvent.click(screen.getByRole('menuitem', { name: VIEW_ERD }));

      expect(callIPCMock).toHaveBeenCalledWith(OpenErd, [
        expect.objectContaining({ request: expect.objectContaining({ provider, database: 'app', schema: 'dbo' }) }),
      ]);
    });

    it('sends dark: true under the dark color scheme', async () => {
      localStorage.setItem('mantine-color-scheme-value', 'dark');
      useProfile(profile('pg', 'postgres'));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready');
      renderWithProviders(<DbProfiles />);

      await menu(textOf('public'));
      await userEvent.click(screen.getByRole('menuitem', { name: VIEW_ERD }));

      expect(callIPCMock).toHaveBeenCalledWith(OpenErd, [expect.objectContaining({ dark: true })]);
    });

    it('sends an empty database for SQLite, which has no database level', async () => {
      useProfile(profile('lite', 'sqlite', { name: 'Local SQLite' }));
      useDbTreeStore.setState({
        opened: { lite: true },
        trees: {
          lite: {
            status: 'ready',
            provider: 'sqlite',
            nodes: buildTreeNodes('lite', null, [schemaOf('main')]),
            databases: [],
            dbs: {},
          },
        },
        expanded: {},
        selected: null,
      } as never);
      renderWithProviders(<DbProfiles />);

      expect(await menu(textOf('main'))).toEqual([VIEW_ERD]);
      await userEvent.click(screen.getByRole('menuitem', { name: VIEW_ERD }));

      expect(callIPCMock).toHaveBeenCalledWith(OpenErd, [
        {
          request: { profileId: 'lite', profileName: 'Local SQLite', provider: 'sqlite', database: '', schema: 'main' },
          dark: false,
        },
      ]);
    });

    it('forgets the schema when the menu closes, so the next right click on the card shows the card menu', async () => {
      useProfile(profile('pg', 'postgres', { name: 'Local PG' }));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready');
      renderWithProviders(<DbProfiles />);
      await menu(textOf('public'));
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());

      const items = await menu(textOf('Local PG'));

      expect(items).not.toContain(VIEW_ERD);
      expect(items).toContain('Disconnect');
    });

    it('closes the menu and forgets the schema when the list scrolls', async () => {
      useProfile(profile('pg', 'postgres'));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready');
      const { container } = renderWithProviders(<DbProfiles />);
      await menu(textOf('public'));

      fireEvent.scroll(container.querySelector('[style*="overflow-y"]') as HTMLElement);
      await flush();

      await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
    });

    it('does nothing when the profile disappeared before the click', async () => {
      useProfile(profile('pg', 'postgres'));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready');
      renderWithProviders(<DbProfiles />);
      await menu(textOf('public'));
      const item = screen.getByRole('menuitem', { name: VIEW_ERD });
      const original = useDbProfileStore.getState().getDbProfileById;
      useDbProfileStore.setState({ getDbProfileById: () => undefined } as never);
      await flush();

      fireEvent.click(item);
      await flush();
      useDbProfileStore.setState({ getDbProfileById: original });

      expect(callIPCMock).not.toHaveBeenCalledWith(OpenErd, expect.anything());
    });
  });

  describe('on a database node', () => {
    it.each(['mysql', 'mariadb'] as const)(
      '%s: View ERD sits above Close database, and the database is the schema',
      async provider => {
        useProfile(profile('m', provider, { name: 'My' }));
        seedDatabaseTree('m', provider, 'sales', 'ready', [schemaOf('sales')]);
        renderWithProviders(<DbProfiles />);

        expect(await menu(textOf('sales'))).toEqual([VIEW_ERD, 'Close database']);
        await userEvent.click(screen.getByRole('menuitem', { name: VIEW_ERD }));

        expect(callIPCMock).toHaveBeenCalledWith(OpenErd, [
          { request: { profileId: 'm', profileName: 'My', provider, database: 'sales', schema: 'sales' }, dark: false },
        ]);
      }
    );

    it.each([
      ['closed', 'closed', ['Open database'], false],
      ['opening', 'loading', ['Open database'], true],
    ] as const)('mysql %s database has no View ERD', async (_, status, expected, disabled) => {
      useProfile(profile('m', 'mysql'));
      seedDatabaseTree('m', 'mysql', 'sales', status);
      renderWithProviders(<DbProfiles />);

      expect(await menu(textOf('sales'))).toEqual(expected);
      expect(screen.getByRole('menuitem', { name: 'Open database' }).hasAttribute('disabled')).toBe(disabled);
    });

    it.each([
      ['ready', 'ready', ['Close database']],
      ['closed', 'closed', ['Open database']],
    ] as const)('postgres %s database keeps its old menu without View ERD', async (_, status, expected) => {
      useProfile(profile('pg', 'postgres'));
      seedDatabaseTree('pg', 'postgres', 'app', status);
      renderWithProviders(<DbProfiles />);

      expect(await menu(textOf('app'))).toEqual(expected);
    });

    it('MongoDB: an open database has only Close database', async () => {
      useProfile(profile('mg', 'mongodb'));
      seedDatabaseTree('mg', 'mongodb', 'shop', 'ready', [schemaOf('shop')]);
      renderWithProviders(<DbProfiles />);

      expect(await menu(textOf('shop'))).toEqual(['Close database']);
    });

    it('Redis: the numbered database has no menu at all', async () => {
      useProfile(profile('rd', 'redis'));
      seedDatabaseTree('rd', 'redis', '0', 'ready');
      renderWithProviders(<DbProfiles />);

      const notPrevented = fireEvent.contextMenu(textOf('db0'));
      await flush();

      expect(notPrevented).toBe(false);
      expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
    });
  });

  describe('profile card menu (RG-F15-01: unchanged)', () => {
    it('keeps the items of a connected profile, without View ERD', async () => {
      useProfile(profile('pg', 'postgres', { name: 'Local PG' }));
      renderWithProviders(<DbProfiles />);

      expect(await menu(textOf('Local PG'))).toEqual(['Disconnect', 'Refresh', 'Export', 'Delete']);
    });

    it('keeps the items of a disconnected profile, without View ERD', async () => {
      useDbProfileStore.setState({ dbProfiles: toProfileMap(profile('pg', 'postgres', { name: 'Local PG' })) });
      renderWithProviders(<DbProfiles />);

      expect(await menu(textOf('Local PG'))).toEqual(['Connect', 'Edit', 'Export', 'Delete']);
    });
  });

  const closeMenu = async () => {
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
  };
  /** Mở menu rồi chờ câu trả lời của `HasErdRust` (nếu có hỏi) được áp vào menu. */
  const settledMenu = async (target: HTMLElement) => {
    await menu(target);
    await flush();
    return screen.getAllByRole('menuitem').map(i => i.textContent);
  };

  describe('RG-F1-01: without the Rust ERD exe the menus and View ERD are unchanged', () => {
    it('keeps the schema menu and calls OpenErd with the same arguments', async () => {
      useProfile(profile('pg', 'postgres', { name: 'Local PG' }));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready');
      renderWithProviders(<DbProfiles />);

      expect(await settledMenu(textOf('public'))).toEqual([VIEW_ERD]);
      await userEvent.click(screen.getByRole('menuitem', { name: VIEW_ERD }));

      expect(callIPCMock).toHaveBeenCalledWith(OpenErd, [
        {
          request: {
            profileId: 'pg',
            profileName: 'Local PG',
            provider: 'postgres',
            database: 'app',
            schema: 'public',
          },
          dark: false,
        },
      ]);
      expect(callIPCMock).not.toHaveBeenCalledWith(OpenErdRust, expect.anything());
    });

    it('keeps the database menu of MySQL and the profile card menu', async () => {
      useProfile(profile('m', 'mysql', { name: 'My' }));
      seedDatabaseTree('m', 'mysql', 'sales', 'ready', [schemaOf('sales')]);
      renderWithProviders(<DbProfiles />);

      expect(await settledMenu(textOf('sales'))).toEqual([VIEW_ERD, 'Close database']);
      await closeMenu();

      expect(await settledMenu(textOf('My'))).toEqual(['Disconnect', 'Refresh', 'Export', 'Delete']);
    });
  });

  describe('RG-F1-02: a menu without View ERD has no View ERD (Rust), even with the exe', () => {
    beforeEach(() => {
      answerHasErdRust(() => true);
    });

    it('on the card of a disconnected profile', async () => {
      useDbProfileStore.setState({ dbProfiles: toProfileMap(profile('pg', 'postgres', { name: 'Local PG' })) });
      renderWithProviders(<DbProfiles />);

      expect(await settledMenu(textOf('Local PG'))).toEqual(['Connect', 'Edit', 'Export', 'Delete']);
    });

    it.each([
      ['postgres', 'ready', ['Close database']],
      ['postgres', 'closed', ['Open database']],
      ['mysql', 'closed', ['Open database']],
      ['mongodb', 'ready', ['Close database']],
    ] as const)('on a %s %s database', async (provider, status, expected) => {
      useProfile(profile('p', provider));
      seedDatabaseTree('p', provider, 'app', status, [schemaOf('app_schema')]);
      renderWithProviders(<DbProfiles />);

      expect(await settledMenu(textOf('app'))).toEqual(expected);
    });
  });

  describe('F1: View ERD (Rust)', () => {
    beforeEach(() => {
      answerHasErdRust(() => true);
    });

    it.each(['postgres', 'sqlserver'] as const)('sits right after View ERD on a %s schema', async provider => {
      useProfile(profile('s', provider));
      seedDatabaseTree('s', provider, 'app', 'ready', [schemaOf('dbo')]);
      renderWithProviders(<DbProfiles />);

      expect(await settledMenu(textOf('dbo'))).toEqual([VIEW_ERD, VIEW_ERD_RUST]);
      expect(callIPCMock).toHaveBeenCalledWith(HasErdRust, []);
    });

    it.each(['mysql', 'mariadb'] as const)('sits between View ERD and Close database on %s', async provider => {
      useProfile(profile('m', provider));
      seedDatabaseTree('m', provider, 'sales', 'ready', [schemaOf('sales')]);
      renderWithProviders(<DbProfiles />);

      expect(await settledMenu(textOf('sales'))).toEqual([VIEW_ERD, VIEW_ERD_RUST, 'Close database']);
    });

    it('is absent when HasErdRust fails (callIPC gives null)', async () => {
      answerHasErdRust(() => null);
      useProfile(profile('pg', 'postgres'));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready');
      renderWithProviders(<DbProfiles />);

      expect(await settledMenu(textOf('public'))).toEqual([VIEW_ERD]);
      expect(hasErdRustCalls()).toBe(1);
    });

    it('asks for the exe only when the opened menu has View ERD, once per opening', async () => {
      useProfile(profile('pg', 'postgres', { name: 'Local PG' }));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready');
      renderWithProviders(<DbProfiles />);

      await settledMenu(textOf('app'));
      await closeMenu();
      await settledMenu(textOf('Local PG'));
      await closeMenu();
      expect(hasErdRustCalls()).toBe(0);

      await settledMenu(textOf('public'));
      expect(hasErdRustCalls()).toBe(1);
    });

    it.each([
      ['false', false],
      ['a failure', null],
    ])('disappears when the next opening answers %s', async (_, next) => {
      useProfile(profile('pg', 'postgres'));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready');
      renderWithProviders(<DbProfiles />);
      expect(await settledMenu(textOf('public'))).toEqual([VIEW_ERD, VIEW_ERD_RUST]);
      await closeMenu();

      answerHasErdRust(() => next);

      expect(await settledMenu(textOf('public'))).toEqual([VIEW_ERD]);
      expect(hasErdRustCalls()).toBe(2);
    });

    it.each([
      [true, false, [VIEW_ERD, VIEW_ERD_RUST]],
      [false, true, [VIEW_ERD]],
    ])('follows the answer of the open menu (%s), not a late one of a closed menu (%s)', async (now, late, items) => {
      const pending: ((value: boolean) => void)[] = [];
      answerHasErdRust(() => new Promise<boolean>(resolve => pending.push(resolve)));
      useProfile(profile('pg', 'postgres'));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready', [schemaOf('public'), schemaOf('sales')]);
      renderWithProviders(<DbProfiles />);
      await menu(textOf('public'));
      await closeMenu();
      await menu(textOf('sales'));
      expect(pending).toHaveLength(2);

      await act(async () => pending[1](now));
      await act(async () => pending[0](late));

      expect(screen.getAllByRole('menuitem').map(i => i.textContent)).toEqual(items);
    });

    it.each([
      ['light', false],
      ['dark', true],
    ])('opens the Rust ERD of that schema under the %s color scheme, without OpenErd', async (scheme, dark) => {
      localStorage.setItem('mantine-color-scheme-value', scheme);
      useProfile(profile('pg', 'postgres', { name: 'Local PG' }));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready');
      renderWithProviders(<DbProfiles />);
      await menu(textOf('public'));

      await userEvent.click(await screen.findByRole('menuitem', { name: VIEW_ERD_RUST }));

      expect(callIPCMock).toHaveBeenCalledWith(OpenErdRust, [
        {
          request: {
            profileId: 'pg',
            profileName: 'Local PG',
            provider: 'postgres',
            database: 'app',
            schema: 'public',
          },
          dark,
        },
      ]);
      expect(callIPCMock).not.toHaveBeenCalledWith(OpenErd, expect.anything());
      expect(toast.success).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
    });

    it('sends the database as the schema for MySQL', async () => {
      useProfile(profile('m', 'mysql', { name: 'My' }));
      seedDatabaseTree('m', 'mysql', 'sales', 'ready', [schemaOf('sales')]);
      renderWithProviders(<DbProfiles />);
      await menu(textOf('sales'));

      await userEvent.click(await screen.findByRole('menuitem', { name: VIEW_ERD_RUST }));

      expect(callIPCMock).toHaveBeenCalledWith(OpenErdRust, [
        {
          request: { profileId: 'm', profileName: 'My', provider: 'mysql', database: 'sales', schema: 'sales' },
          dark: false,
        },
      ]);
    });

    it('does nothing when the profile disappeared before the click', async () => {
      useProfile(profile('pg', 'postgres'));
      seedDatabaseTree('pg', 'postgres', 'app', 'ready');
      renderWithProviders(<DbProfiles />);
      await menu(textOf('public'));
      const item = await screen.findByRole('menuitem', { name: VIEW_ERD_RUST });
      const original = useDbProfileStore.getState().getDbProfileById;
      useDbProfileStore.setState({ getDbProfileById: () => undefined } as never);
      await flush();

      fireEvent.click(item);
      await flush();
      useDbProfileStore.setState({ getDbProfileById: original });

      expect(callIPCMock).not.toHaveBeenCalledWith(OpenErdRust, expect.anything());
    });
  });
});
