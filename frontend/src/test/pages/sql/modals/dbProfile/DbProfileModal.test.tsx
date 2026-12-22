import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChooseAuthFile } from '@wails/S3Browser/internal/handlers/buckethandler';
import {
  ChooseDbFile,
  ConnectDbWithInput,
  CreateDbProfile,
  TestDbConnection,
  UpdateDbProfileById,
} from '@wails/S3Browser/internal/handlers/dbhandler';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useModalStackStore } from '@/common/stores/modalStackStore';
import { callIPC } from '@/common/utils/ipcUtils';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import DbProfileModal from '@/pages/sql/modals/dbProfile/DbProfileModal';
import { type DbProfile, useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { fillsByName } from '@/test/_helpers/buttonFill';
import { pgProfile, sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn() } }));
vi.mock('@/components/modals/confirm/ConfirmModal', () => ({ default: { show: vi.fn() } }));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/buckethandler', () => ({ ChooseAuthFile: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  ChooseDbFile: vi.fn(),
  ConnectDb: vi.fn(),
  ConnectDbWithInput: vi.fn(),
  CreateDbProfile: vi.fn(),
  DeleteDbProfileById: vi.fn(),
  DisconnectDb: vi.fn(),
  GetAllDbProfile: vi.fn(),
  TestDbConnection: vi.fn(),
  UpdateDbProfileById: vi.fn(),
}));

const confirmShowMock = vi.mocked(ConfirmModal.show);
const callIPCMock = vi.mocked(callIPC);

const sqliteOutput = (extra: Record<string, unknown> = {}) => ({
  id: 'sqlite-1',
  name: 'Sample',
  color: '#fff',
  provider: 'sqlite',
  config: { filePath: 'C:/data/sample.db', readOnly: false },
  hasSecret: false,
  ...extra,
});

const pgOutput = (extra: Record<string, unknown> = {}) => ({
  id: 'pg-new',
  name: 'Prod DB',
  color: '#fff',
  provider: 'postgres',
  config: { host: 'db.local', port: 5432, database: 'app', username: 'me', sslMode: 'prefer' },
  hasSecret: true,
  ...extra,
});

const localPg = pgProfile('mock-pg-local', { name: 'Local PostgreSQL' });
const stagingPg = pgProfile('mock-pg-staging', {
  name: 'Staging PostgreSQL',
  config: { host: 'staging.db.example.com', port: 5432, database: 'app', username: 'app_user', sslMode: 'require' },
  hasSecret: true,
  isConnected: true,
});
const sampleSqlite = (extra: Partial<DbProfile> = {}) =>
  sqliteProfile('sqlite-1', { name: 'Sample', config: { filePath: 'C:/data/sample.db', readOnly: false }, ...extra });
const SEEDED = 2;

/** Đưa các profile vào store giống như thao tác tải từ backend. */
const seed = (...profiles: DbProfile[]) => useDbProfileStore.setState({ dbProfiles: toProfileMap(...profiles) });

const flush = () => act(async () => {});

type Props = Parameters<typeof DbProfileModal.show>[0];

async function open(props?: Props) {
  renderWithProviders(<div />);
  let result!: Promise<unknown>;
  act(() => {
    result = DbProfileModal.show(props);
  });
  await flush();
  const settled = { value: undefined as unknown };
  void result.then(v => {
    settled.value = v;
  });
  return { result, settled, user: userEvent.setup() };
}

const field = (label: RegExp) => screen.getByLabelText(label, { selector: 'input' });
const nameInput = () => field(/^Profile name/);
const title = (name: string) => screen.queryByRole('heading', { name });
const typeField = () => field(/^Database type/);
/** Dấu * của nhãn (Mantine `withAsterisk`). */
const hasAsterisk = (input: HTMLElement) =>
  input.closest('.mantine-InputWrapper-root')?.querySelector('.mantine-InputWrapper-required') != null;

async function pickType(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(typeField());
  await user.click(await screen.findByRole('option', { name, hidden: true }));
}
const saved = () => Object.values(useDbProfileStore.getState().dbProfiles);

async function fillPostgres(user: ReturnType<typeof userEvent.setup>) {
  // Dán thay vì nhập từng ký tự để test không vượt timeout 5 giây khi chạy chậm do coverage.
  for (const [label, value] of [
    [/^Host/, 'db.local'],
    [/^Database(?! type)/, 'app'],
    [/^Username/, 'me'],
  ] as const) {
    await user.click(field(label));
    await user.paste(value);
  }
}

describe('DbProfileModal', () => {
  beforeEach(() => {
    useModalStackStore.getState().reset();
    useDbProfileStore.getState().reset();
    seed(localPg, stagingPg);
    confirmShowMock.mockResolvedValue(true as never);
  });

  it.each([
    ['create', undefined, 'Create database profile'],
    ['edit', { profile: stagingPg }, 'Edit database profile'],
    ['connect', { profile: stagingPg, mode: 'connect' }, 'Connect to database'],
  ] as [string, Props, string][])('names the dialog after its %s title', async (_mode, props, name) => {
    await open(props);

    expect(screen.getByRole('dialog', { name })).toBeInTheDocument();
  });

  describe('create', () => {
    it('shows the create title, a default name, PostgreSQL fields and Cancel left / Create right', async () => {
      await open();

      expect(title('Create database profile')).toBeInTheDocument();
      expect((nameInput() as HTMLInputElement).value).toMatch(/^Connection No\./);
      expect(field(/^Host/)).toBeInTheDocument();
      expect(field(/^Port/)).toHaveValue('5432');
      expect(field(/^Password/)).toHaveAttribute('type', 'password');
      expect(screen.queryByLabelText(/^Database file path/)).not.toBeInTheDocument();
      const footer = screen.getByRole('button', { name: 'Cancel' }).parentElement as HTMLElement;
      expect(Array.from(footer.querySelectorAll('button')).map(b => b.textContent)).toEqual([
        'Cancel',
        'Create profile',
      ]);
      expect(screen.queryByRole('checkbox', { name: 'Save password' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Test connection' })).not.toBeInTheDocument();
    });

    it('saves a PostgreSQL profile through CreateDbProfile (password as secret), toasts, stores it and closes', async () => {
      callIPCMock.mockResolvedValue(pgOutput() as never);
      const { user } = await open();
      await user.clear(nameInput());
      await user.click(nameInput());
      await user.paste('  Prod DB ');
      await fillPostgres(user);
      await user.click(field(/^Password/));
      await user.paste('pw');

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      await waitFor(() => expect(title('Create database profile')).not.toBeInTheDocument());
      expect(callIPCMock).toHaveBeenCalledWith(CreateDbProfile, [
        {
          id: undefined,
          name: 'Prod DB',
          color: expect.any(String),
          provider: 'postgres',
          config: { host: 'db.local', port: 5432, database: 'app', username: 'me', sslMode: 'prefer', caFile: '' },
          secret: 'pw',
        },
      ]);
      expect(useDbProfileStore.getState().dbProfiles['pg-new']).toEqual({
        id: 'pg-new',
        name: 'Prod DB',
        color: '#fff',
        provider: 'postgres',
        config: pgOutput().config,
        hasSecret: true,
        isConnected: false,
      });
      expect(toast.success).toHaveBeenCalledWith('Created profile Prod DB');
      expect(confirmShowMock).not.toHaveBeenCalled();
    });

    it('shows required errors (name, host, username; not database) and does not save when the form is empty', async () => {
      const { user } = await open();
      await user.clear(nameInput());

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      expect(await screen.findAllByText(/is required/)).toHaveLength(3);
      expect(saved()).toHaveLength(SEEDED);
      expect(toast.success).not.toHaveBeenCalled();
      expect(title('Create database profile')).toBeInTheDocument();
    });

    it('does not require the database, and describes what an empty one means', async () => {
      callIPCMock.mockResolvedValue(
        pgOutput({ config: { host: 'db.local', port: 5432, database: '', username: 'me' } }) as never
      );
      const { user } = await open();
      expect(
        screen.getByText('Database used to sign in; it opens on Connect. Leave empty to use postgres.')
      ).toBeInTheDocument();
      expect(field(/^Database(?! type)/)).not.toBeRequired();
      await user.click(field(/^Host/));
      await user.paste('db.local');
      await user.click(field(/^Username/));
      await user.paste('me');

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(callIPCMock.mock.calls[0][1]).toEqual([
        expect.objectContaining({ config: expect.objectContaining({ database: '' }) }),
      ]);
    });

    it.each([
      ['MySQL', 'information_schema'],
      ['MariaDB', 'information_schema'],
      ['SQL Server', 'master'],
      ['PostgreSQL', 'postgres'],
    ])('describes the empty database of %s as %s', async (name, database) => {
      const { user } = await open();
      if (name !== 'PostgreSQL') await pickType(user, name);

      expect(typeField()).toHaveValue(name);
      expect(
        screen.getByText(`Database used to sign in; it opens on Connect. Leave empty to use ${database}.`)
      ).toBeInTheDocument();
    });

    it.each([
      ['MongoDB', '27017'],
      ['Redis', '6379'],
    ])('sets the default port of %s', async (name, port) => {
      const { user } = await open();
      await pickType(user, name);

      expect(typeField()).toHaveValue(name);
      expect(field(/^Port/)).toHaveValue(port);
      expect(screen.queryByLabelText(/^Database file path/)).not.toBeInTheDocument();
    });

    it.each([
      ['MongoDB', 'Database opened on Connect. Leave empty to use admin. Sign-in always uses the admin database.'],
      ['Redis', 'Database number opened on Connect (0–65535). Leave empty to use 0.'],
    ])('describes the database of %s with its own text', async (name, text) => {
      const { user } = await open();
      await pickType(user, name);

      expect(screen.getByText(text)).toBeInTheDocument();
      expect(screen.queryByText(/Database used to sign in/)).not.toBeInTheDocument();
    });

    it.each(['MongoDB', 'Redis'])('labels the username of %s as optional and not required', async name => {
      const { user } = await open();
      await pickType(user, name);

      expect(hasAsterisk(field(/^Username \(optional\)/))).toBe(false);
      expect(screen.queryByLabelText(/^Username(?! \(optional\))/)).not.toBeInTheDocument();
    });

    it('keeps the username required (no "optional") for PostgreSQL and MySQL', async () => {
      const { user } = await open();
      expect(hasAsterisk(field(/^Username/))).toBe(true);
      expect(screen.queryByLabelText(/^Username \(optional\)/)).not.toBeInTheDocument();
      await pickType(user, 'MySQL');
      expect(hasAsterisk(field(/^Username/))).toBe(true);
      expect(screen.queryByLabelText(/^Username \(optional\)/)).not.toBeInTheDocument();
    });

    it('saves a Redis profile without a username through CreateDbProfile', async () => {
      callIPCMock.mockResolvedValue(
        pgOutput({ provider: 'redis', config: { host: 'r.local', port: 6379, database: '2', username: '' } }) as never
      );
      const { user } = await open();
      await pickType(user, 'Redis');
      await user.click(field(/^Host/));
      await user.paste('r.local');
      await user.click(field(/^Database(?! type)/));
      await user.paste('2');

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(callIPCMock).toHaveBeenCalledWith(CreateDbProfile, [
        expect.objectContaining({
          provider: 'redis',
          config: expect.objectContaining({ host: 'r.local', port: 6379, database: '2', username: '' }),
        }),
      ]);
    });

    it('rejects a Redis database that is not a number and does not save', async () => {
      const { user } = await open();
      await pickType(user, 'Redis');
      await user.click(field(/^Host/));
      await user.paste('r.local');
      await user.click(field(/^Database(?! type)/));
      await user.paste('x');

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      expect(await screen.findByText(/must be between 0 and 65535/)).toBeInTheDocument();
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('saves a MongoDB profile without a username through CreateDbProfile', async () => {
      callIPCMock.mockResolvedValue(
        pgOutput({ provider: 'mongodb', config: { host: 'm.local', port: 27017, database: '', username: '' } }) as never
      );
      const { user } = await open();
      await pickType(user, 'MongoDB');
      await user.click(field(/^Host/));
      await user.paste('m.local');

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(callIPCMock).toHaveBeenCalledWith(CreateDbProfile, [
        expect.objectContaining({
          provider: 'mongodb',
          config: expect.objectContaining({ host: 'm.local', port: 27017, username: '' }),
        }),
      ]);
    });

    it.each([
      ['MySQL', '3306'],
      ['MariaDB', '3306'],
      ['SQL Server', '1433'],
    ])('sets the default port of %s when the port is still the PostgreSQL default', async (name, port) => {
      const { user } = await open();
      await pickType(user, name);

      expect(field(/^Port/)).toHaveValue(port);
      expect(screen.queryByLabelText(/^Database file path/)).not.toBeInTheDocument();
      expect(field(/^Host/)).toBeInTheDocument();
    });

    it('keeps a typed port when the provider changes, and follows the default when it is untouched', async () => {
      const { user } = await open();
      await pickType(user, 'MySQL');
      expect(field(/^Port/)).toHaveValue('3306');

      await user.clear(field(/^Port/));
      await user.type(field(/^Port/), '13306');
      await pickType(user, 'MariaDB');
      expect(field(/^Port/)).toHaveValue('13306');

      await user.clear(field(/^Port/));
      await pickType(user, 'SQL Server');
      expect(field(/^Port/)).toHaveValue('1433');

      await pickType(user, 'PostgreSQL');
      expect(field(/^Port/)).toHaveValue('5432');
    });

    it('follows the new default port after passing through SQLite when the hidden port was a default', async () => {
      const { user } = await open();
      await pickType(user, 'MySQL');
      await pickType(user, 'SQLite');
      await screen.findByLabelText(/^Database file path/);

      await pickType(user, 'SQL Server');

      expect(await screen.findByLabelText(/^Host/)).toBeInTheDocument();
      expect(field(/^Port/)).toHaveValue('1433');
    });

    it('keeps a typed port after passing through SQLite', async () => {
      const { user } = await open();
      await user.clear(field(/^Port/));
      await user.type(field(/^Port/), '15432');
      await pickType(user, 'SQLite');
      await screen.findByLabelText(/^Database file path/);

      await pickType(user, 'MySQL');

      expect(await screen.findByLabelText(/^Host/)).toBeInTheDocument();
      expect(field(/^Port/)).toHaveValue('15432');
    });

    it('uses the MySQL default port when a SQLite profile is switched to MySQL', async () => {
      const sqlite = sampleSqlite();
      seed(sqlite);
      const { user } = await open({ profile: sqlite });
      await screen.findByLabelText(/^Database file path/);

      await pickType(user, 'MySQL');

      expect(await screen.findByLabelText(/^Host/)).toBeInTheDocument();
      expect(field(/^Port/)).toHaveValue('3306');
    });

    it('saves a MySQL profile with provider mysql and its port', async () => {
      callIPCMock.mockResolvedValue(
        pgOutput({
          provider: 'mysql',
          config: { host: 'db.local', port: 3306, database: 'app', username: 'me' },
        }) as never
      );
      const { user } = await open();
      await pickType(user, 'MySQL');
      await fillPostgres(user);

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(callIPCMock).toHaveBeenCalledWith(CreateDbProfile, [
        expect.objectContaining({
          provider: 'mysql',
          config: expect.objectContaining({ host: 'db.local', port: 3306, database: 'app', username: 'me' }),
        }),
      ]);
    });

    it('edits a saved SQL Server profile with its own port and keeps its database description', async () => {
      const mssql = pgProfile('ms-1', {
        name: 'MS',
        provider: 'sqlserver',
        config: { host: 'h', port: 1433, database: '', username: 'sa' },
        hasSecret: true,
      });
      seed(localPg, mssql);
      await open({ profile: mssql });

      expect(typeField()).toHaveValue('SQL Server');
      expect(field(/^Port/)).toHaveValue('1433');
      expect(screen.getByText(/Leave empty to use master\./)).toBeInTheDocument();
    });

    it('rejects a port outside 1..65535', async () => {
      const { user } = await open();
      await fillPostgres(user);
      await user.clear(field(/^Port/));
      await user.type(field(/^Port/), '70000');

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      expect(await screen.findByText(/must be between/)).toBeInTheDocument();
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('rejects a name already used by another profile, ignoring case and spaces', async () => {
      const { user } = await open();
      await user.clear(nameInput());
      await user.type(nameInput(), '  local postgresql ');
      await fillPostgres(user);

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      expect(await screen.findByText(/already exists/)).toBeInTheDocument();
      expect(saved()).toHaveLength(SEEDED);
    });

    it('lets the user pick an SSL mode', async () => {
      callIPCMock.mockResolvedValue(pgOutput() as never);
      const { user } = await open();
      await fillPostgres(user);
      await user.click(field(/^SSL mode/));
      await user.click(await screen.findByRole('option', { name: 'Require', hidden: true }));

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(callIPCMock.mock.calls[0][1]).toEqual([
        expect.objectContaining({ config: expect.objectContaining({ host: 'db.local', sslMode: 'require' }) }),
      ]);
    });

    describe('CA certificate file', () => {
      const pickSslMode = async (user: ReturnType<typeof userEvent.setup>, option: string) => {
        await user.click(field(/^SSL mode/));
        await user.click(await screen.findByRole('option', { name: option, hidden: true }));
      };
      const caField = () => screen.queryByLabelText(/^CA certificate file/, { selector: 'input' });

      it.each(['Disable', 'Allow', 'Prefer', 'Require'])('is hidden for the %s SSL mode', async option => {
        const { user } = await open();
        await pickSslMode(user, option);
        expect(caField()).not.toBeInTheDocument();
      });

      it.each(['Verify CA', 'Verify full'])('is shown for the %s SSL mode, with its description', async option => {
        const { user } = await open();
        await pickSslMode(user, option);
        expect(caField()).toBeInTheDocument();
        expect(screen.getByText('Leave empty to use the Windows certificate store.')).toBeInTheDocument();
      });

      it.each([
        ['a path', 'C:/ca.pem', 'C:/ca.pem'],
        ['an empty path (dialog canceled)', '', 'C:/old.pem'],
        ['null (the call failed)', null, 'C:/old.pem'],
      ])('the choose-file button asks the backend for a CA file; %s', async (_n, picked, expected) => {
        callIPCMock.mockResolvedValue(picked as never);
        const { user } = await open();
        await pickSslMode(user, 'Verify full');
        await user.type(caField() as HTMLElement, 'C:/old.pem');

        await user.click(screen.getByRole('button', { name: 'Choose file' }));

        await waitFor(() => expect(callIPCMock).toHaveBeenCalledWith(ChooseAuthFile, ['ca']));
        await waitFor(() => expect(caField()).toHaveValue(expected));
      });

      it('is sent (trimmed) for Verify full', async () => {
        callIPCMock.mockResolvedValue(pgOutput() as never);
        const { user } = await open();
        await fillPostgres(user);
        await pickSslMode(user, 'Verify full');
        await user.type(caField() as HTMLElement, ' C:/ca.pem ');

        await user.click(screen.getByRole('button', { name: 'Create profile' }));

        await waitFor(() => expect(toast.success).toHaveBeenCalled());
        expect(callIPCMock.mock.calls[0][1]).toEqual([
          expect.objectContaining({
            config: expect.objectContaining({ sslMode: 'verify-full', caFile: 'C:/ca.pem' }),
          }),
        ]);
      });

      it('is not sent for Require even when a path was typed before', async () => {
        callIPCMock.mockResolvedValue(pgOutput() as never);
        const { user } = await open();
        await fillPostgres(user);
        await pickSslMode(user, 'Verify CA');
        await user.type(caField() as HTMLElement, 'C:/ca.pem');
        await pickSslMode(user, 'Require');

        await user.click(screen.getByRole('button', { name: 'Create profile' }));

        await waitFor(() => expect(toast.success).toHaveBeenCalled());
        expect(callIPCMock.mock.calls[0][1]).toEqual([
          expect.objectContaining({ config: expect.objectContaining({ sslMode: 'require', caFile: '' }) }),
        ]);
      });

      it('prefills the saved CA file when editing a profile with a verifying mode', async () => {
        const profile = pgProfile('pg-ca', {
          config: {
            host: 'h',
            port: 5432,
            database: 'app',
            username: 'u',
            sslMode: 'verify-ca',
            caFile: 'C:/saved.pem',
          },
        });
        seed(profile);
        await open({ profile });
        expect(caField()).toHaveValue('C:/saved.pem');
      });
    });

    it('labels the DB type control and its options from the translations', async () => {
      await open();

      expect(typeField()).toHaveValue('PostgreSQL');
      await userEvent.setup().click(typeField());
      const names = (await screen.findAllByRole('option', { hidden: true })).map(o => o.textContent).slice(0, 5);
      expect(names).toEqual(['PostgreSQL', 'MySQL', 'MariaDB', 'SQL Server', 'SQLite']);
    });

    it('switches to SQLite: shows the file path, hides PostgreSQL fields and drops earlier errors', async () => {
      const { user } = await open();
      await user.click(screen.getByRole('button', { name: 'Create profile' }));
      await screen.findAllByText(/is required/);

      await pickType(user, 'SQLite');

      expect(await screen.findByLabelText(/^Database file path/)).toBeInTheDocument();
      expect(screen.queryByLabelText(/^Host/)).not.toBeInTheDocument();
      expect(screen.queryByText(/is required/)).not.toBeInTheDocument();
    });

    it('saves a SQLite profile through CreateDbProfile with only the file path, then closes', async () => {
      callIPCMock.mockResolvedValue(
        sqliteOutput({ id: 'new-id', name: 'My file', config: { filePath: 'C:/data/x.db', readOnly: false } }) as never
      );
      const { user } = await open();
      await pickType(user, 'SQLite');
      await user.clear(nameInput());
      await user.type(nameInput(), 'My file');
      await user.type(await screen.findByLabelText(/^Database file path/), ' C:/data/x.db ');

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Created profile My file'));
      expect(callIPCMock).toHaveBeenCalledWith(CreateDbProfile, [
        {
          id: undefined,
          name: 'My file',
          color: expect.any(String),
          provider: 'sqlite',
          config: { filePath: 'C:/data/x.db', readOnly: false },
        },
      ]);
      expect(useDbProfileStore.getState().dbProfiles['new-id']).toMatchObject({ provider: 'sqlite' });
      await waitFor(() => expect(title('Create database profile')).not.toBeInTheDocument());
    });

    it('keeps the modal open and stores nothing when the backend refuses the SQLite profile', async () => {
      callIPCMock.mockResolvedValue(null);
      const { user } = await open();
      await pickType(user, 'SQLite');
      await user.type(await screen.findByLabelText(/^Database file path/), 'C:/data/x.db');

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      await waitFor(() => expect(callIPCMock).toHaveBeenCalled());
      expect(toast.success).not.toHaveBeenCalled();
      expect(title('Create database profile')).toBeInTheDocument();
      expect(saved()).toHaveLength(SEEDED);
      await waitFor(() => expect(screen.getByRole('button', { name: 'Create profile' })).toBeEnabled());
    });

    it('sends readOnly when the switch is turned on', async () => {
      callIPCMock.mockResolvedValue(sqliteOutput({ config: { filePath: 'C:/data/x.db', readOnly: true } }) as never);
      const { user } = await open();
      await pickType(user, 'SQLite');
      await user.type(await screen.findByLabelText(/^Database file path/), 'C:/data/x.db');
      await user.click(screen.getByRole('switch', { name: /Open read-only/ }));

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(callIPCMock.mock.calls[0][1]).toEqual([
        expect.objectContaining({ config: { filePath: 'C:/data/x.db', readOnly: true } }),
      ]);
    });

    it('shows the read-only switch (off by default) only for SQLite', async () => {
      const { user } = await open();
      expect(screen.queryByRole('switch', { name: /Open read-only/ })).not.toBeInTheDocument();

      await pickType(user, 'SQLite');

      const readOnly = await screen.findByRole('switch', { name: /Open read-only/ });
      expect(readOnly).not.toBeChecked();
      expect(screen.getByText('Changes are rejected, so the file stays untouched.')).toBeInTheDocument();

      await pickType(user, 'PostgreSQL');

      await waitFor(() => expect(screen.queryByRole('switch', { name: /Open read-only/ })).not.toBeInTheDocument());
    });

    it('keeps the modal open and stores nothing when the backend refuses the PostgreSQL profile', async () => {
      callIPCMock.mockResolvedValue(null);
      const { user } = await open();
      await fillPostgres(user);

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      await waitFor(() => expect(callIPCMock).toHaveBeenCalledWith(CreateDbProfile, expect.anything()));
      expect(toast.success).not.toHaveBeenCalled();
      expect(title('Create database profile')).toBeInTheDocument();
      expect(saved()).toHaveLength(SEEDED);
      await waitFor(() => expect(screen.getByRole('button', { name: 'Create profile' })).toBeEnabled());
    });

    it('requires the file path for SQLite', async () => {
      const { user } = await open();
      await pickType(user, 'SQLite');
      await screen.findByLabelText(/^Database file path/);

      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      expect(await screen.findByText(/is required/)).toBeInTheDocument();
      expect(toast.success).not.toHaveBeenCalled();
    });

    it.each([
      ['a path', 'C:/picked.db', 'C:/picked.db'],
      ['an empty path (dialog canceled)', '', 'C:/old.db'],
      ['null (the call failed)', null, 'C:/old.db'],
    ])('the choose-file button asks the backend; %s', async (_n, picked, expected) => {
      callIPCMock.mockResolvedValue(picked as never);
      const { user } = await open();
      await pickType(user, 'SQLite');
      await user.type(await screen.findByLabelText(/^Database file path/), 'C:/old.db');

      await user.click(screen.getByRole('button', { name: 'Choose file' }));

      await waitFor(() => expect(callIPCMock).toHaveBeenCalledWith(ChooseDbFile, []));
      await waitFor(() => expect(screen.getByLabelText(/^Database file path/)).toHaveValue(expected));
    });
  });

  describe('edit', () => {
    const profile = stagingPg;

    it('shows the edit title, prefilled values and the Update button', async () => {
      await open({ profile });

      expect(title('Edit database profile')).toBeInTheDocument();
      expect(nameInput()).toHaveValue('Staging PostgreSQL');
      expect(field(/^Host/)).toHaveValue('staging.db.example.com');
      expect(field(/^Username/)).toHaveValue('app_user');
      expect(screen.getByRole('button', { name: 'Update profile' })).toBeInTheDocument();
    });

    it('prefills the SQLite file path and the read-only switch for a SQLite profile', async () => {
      const readOnlyProfile = sampleSqlite({ config: { filePath: 'C:/data/sample.db', readOnly: true } });
      seed(readOnlyProfile);
      await open({ profile: readOnlyProfile });

      expect(await screen.findByLabelText(/^Database file path/)).toHaveValue('C:/data/sample.db');
      expect(screen.getByRole('switch', { name: /Open read-only/ })).toBeChecked();
    });

    it('updates a SQLite profile through UpdateDbProfileById with its id, keeping the connected flag', async () => {
      seed(localPg, stagingPg, sampleSqlite({ isConnected: true }));
      callIPCMock.mockResolvedValue(sqliteOutput() as never);
      const { user } = await open({ profile: sampleSqlite({ isConnected: true }) });

      await user.click(screen.getByRole('button', { name: 'Update profile' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Updated profile Sample'));
      expect(confirmShowMock).toHaveBeenCalledWith({ type: 'info', confirmCode: 'C000001' });
      expect(callIPCMock).toHaveBeenCalledWith(UpdateDbProfileById, [
        expect.objectContaining({
          id: 'sqlite-1',
          provider: 'sqlite',
          config: { filePath: 'C:/data/sample.db', readOnly: false },
        }),
      ]);
      expect(useDbProfileStore.getState().dbProfiles['sqlite-1']?.isConnected).toBe(true);
    });

    it('keeps the modal open when the backend refuses the SQLite update', async () => {
      callIPCMock.mockResolvedValue(null);
      const { user } = await open({ profile: sampleSqlite() });

      await user.click(screen.getByRole('button', { name: 'Update profile' }));

      await waitFor(() => expect(callIPCMock).toHaveBeenCalled());
      expect(toast.success).not.toHaveBeenCalled();
      expect(title('Edit database profile')).toBeInTheDocument();
    });

    it('asks for confirmation, then updates the same profile through UpdateDbProfileById and keeps its connected flag', async () => {
      callIPCMock.mockResolvedValue(
        pgOutput({
          id: 'mock-pg-staging',
          name: 'Staging PostgreSQL',
          config: { ...profile.config, host: 'new.host' },
        }) as never
      );
      const { user } = await open({ profile });
      await user.clear(field(/^Host/));
      await user.type(field(/^Host/), 'new.host');

      await user.click(screen.getByRole('button', { name: 'Update profile' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Updated profile Staging PostgreSQL'));
      expect(confirmShowMock).toHaveBeenCalledWith({ type: 'info', confirmCode: 'C000001' });
      expect(callIPCMock).toHaveBeenCalledWith(UpdateDbProfileById, [
        expect.objectContaining({ id: 'mock-pg-staging', provider: 'postgres', secret: '' }),
      ]);
      const updated = useDbProfileStore.getState().dbProfiles['mock-pg-staging'];
      expect(updated?.config.host).toBe('new.host');
      expect(updated).toMatchObject({ isConnected: true, id: 'mock-pg-staging' });
      expect(saved()).toHaveLength(SEEDED);
      await waitFor(() => expect(title('Edit database profile')).not.toBeInTheDocument());
    });

    it('does not save and stays open when the confirmation is declined', async () => {
      confirmShowMock.mockResolvedValue(false as never);
      const { user } = await open({ profile });
      await user.clear(field(/^Host/));
      await user.type(field(/^Host/), 'new.host');

      await user.click(screen.getByRole('button', { name: 'Update profile' }));

      await waitFor(() => expect(confirmShowMock).toHaveBeenCalled());
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(useDbProfileStore.getState().dbProfiles['mock-pg-staging']?.config.host).toBe('staging.db.example.com');
      expect(toast.success).not.toHaveBeenCalled();
      expect(title('Edit database profile')).toBeInTheDocument();
    });

    it('allows keeping its own name', async () => {
      callIPCMock.mockResolvedValue(pgOutput({ id: 'mock-pg-staging', name: 'Staging PostgreSQL' }) as never);
      const { user } = await open({ profile });
      await user.click(screen.getByRole('button', { name: 'Update profile' }));
      await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    });

    it('rejects the name of another profile', async () => {
      const { user } = await open({ profile });
      await user.clear(nameInput());
      await user.type(nameInput(), 'Local PostgreSQL');

      await user.click(screen.getByRole('button', { name: 'Update profile' }));

      expect(await screen.findByText(/already exists/)).toBeInTheDocument();
      expect(confirmShowMock).not.toHaveBeenCalled();
    });
  });

  describe('edit: provider change, password hint and lock', () => {
    const hint = 'Disconnect to edit the file path, read-only mode and database type.';

    it('shows the keep-password hint when the profile has a saved password and the provider is unchanged', async () => {
      const pgSaved = { ...stagingPg, isConnected: false };
      seed(localPg, pgSaved);
      await open({ profile: pgSaved });
      expect(screen.getByText('Leave empty to keep the saved password.')).toBeInTheDocument();
    });

    it('hides the keep-password hint when the profile has no saved password', async () => {
      seed(localPg, stagingPg);
      await open({ profile: localPg });
      expect(field(/^Password/)).toBeInTheDocument();
      expect(screen.queryByText('Leave empty to keep the saved password.')).not.toBeInTheDocument();
    });

    it('lets a disconnected profile change provider; the hint disappears and the input has the new config only', async () => {
      const pgSaved = { ...stagingPg, isConnected: false };
      seed(localPg, pgSaved);
      callIPCMock.mockResolvedValue(sqliteOutput({ id: 'mock-pg-staging', name: 'Staging PostgreSQL' }) as never);
      const { user } = await open({ profile: pgSaved });
      expect(typeField()).toBeEnabled();

      await pickType(user, 'SQLite');
      await user.type(await screen.findByLabelText(/^Database file path/), 'C:/new.db');
      await user.click(screen.getByRole('button', { name: 'Update profile' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Updated profile Staging PostgreSQL'));
      expect(callIPCMock).toHaveBeenCalledWith(UpdateDbProfileById, [
        {
          id: 'mock-pg-staging',
          name: 'Staging PostgreSQL',
          color: expect.any(String),
          provider: 'sqlite',
          config: { filePath: 'C:/new.db', readOnly: false },
        },
      ]);
      expect(useDbProfileStore.getState().dbProfiles['mock-pg-staging']?.provider).toBe('sqlite');
    });

    it('does not show the keep-password hint once the provider differs from the saved one', async () => {
      const saved = sampleSqlite({ hasSecret: true });
      seed(localPg, saved);
      const { user } = await open({ profile: saved });

      await pickType(user, 'PostgreSQL');

      expect(await screen.findByLabelText(/^Host/)).toBeInTheDocument();
      expect(screen.queryByText('Leave empty to keep the saved password.')).not.toBeInTheDocument();
    });

    it('locks the DB type, file path, choose-file button and read-only switch while connected, but not name and color', async () => {
      const connected = sampleSqlite({ isConnected: true });
      seed(localPg, connected);
      const { user } = await open({ profile: connected });

      expect(screen.getByText(hint)).toBeInTheDocument();
      expect(typeField()).toBeDisabled();
      expect(screen.getByLabelText(/^Database file path/)).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Choose file' })).toBeDisabled();
      expect(screen.getByRole('switch', { name: /Open read-only/ })).toBeDisabled();
      expect(nameInput()).toBeEnabled();
      expect(field(/^Profile color/)).toBeEnabled();

      await user.clear(nameInput());
      await user.type(nameInput(), 'Renamed');
      expect(nameInput()).toHaveValue('Renamed');
    });

    it('locks the DB type of a connected PostgreSQL profile but shows no disconnect hint', async () => {
      const connected = pgProfile('mock-pg-staging', { name: 'Staging PostgreSQL', isConnected: true });
      seed(localPg, connected);
      await open({ profile: connected });

      expect(typeField()).toBeDisabled();
      expect(screen.queryByText(hint)).not.toBeInTheDocument();
    });

    it('saves a new name of a connected profile with the same config', async () => {
      const connected = sampleSqlite({ isConnected: true });
      seed(localPg, connected);
      callIPCMock.mockResolvedValue(sqliteOutput({ name: 'Renamed' }) as never);
      const { user } = await open({ profile: connected });
      await user.clear(nameInput());
      await user.type(nameInput(), 'Renamed');

      await user.click(screen.getByRole('button', { name: 'Update profile' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Updated profile Renamed'));
      expect(callIPCMock).toHaveBeenCalledWith(UpdateDbProfileById, [
        expect.objectContaining({
          id: 'sqlite-1',
          name: 'Renamed',
          config: { filePath: 'C:/data/sample.db', readOnly: false },
        }),
      ]);
    });

    it('does not lock a disconnected profile and shows no hint', async () => {
      const idle = sampleSqlite();
      seed(localPg, idle);
      await open({ profile: idle });

      expect(screen.queryByText(hint)).not.toBeInTheDocument();
      expect(typeField()).toBeEnabled();
      expect(screen.getByLabelText(/^Database file path/)).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Choose file' })).toBeEnabled();
      expect(screen.getByRole('switch', { name: /Open read-only/ })).toBeEnabled();
    });

    it('follows the live connected flag: the lock appears when the profile connects while the modal is open', async () => {
      const idle = sampleSqlite();
      seed(localPg, idle);
      await open({ profile: idle });
      expect(screen.getByLabelText(/^Database file path/)).toBeEnabled();

      act(() => useDbProfileStore.getState().setConnected('sqlite-1', true));

      expect(await screen.findByText(hint)).toBeInTheDocument();
      expect(screen.getByLabelText(/^Database file path/)).toBeDisabled();
    });

    it('is not locked in create mode', async () => {
      await open();
      expect(screen.queryByText(hint)).not.toBeInTheDocument();
      expect(typeField()).toBeEnabled();
    });
  });

  describe('connect (new connection)', () => {
    const connectButton = () => screen.getByRole('button', { name: 'Connect' });
    const testButton = () => screen.getByRole('button', { name: 'Test connection' });
    const savePassword = () => screen.getByRole('checkbox', { name: 'Save password' });
    const connectTitle = () => title('Connect to database');
    const connected = (extra: Record<string, unknown> = {}) => pgOutput({ name: 'Prod DB', ...extra });

    async function openAndFill() {
      const handle = await open({ mode: 'connect' });
      await handle.user.clear(nameInput());
      await handle.user.click(nameInput());
      await handle.user.paste('  Prod DB ');
      await fillPostgres(handle.user);
      await handle.user.click(field(/^Password/));
      await handle.user.paste('pw');
      return handle;
    }

    it('shows the connect title, an unticked Save password, Cancel left and Test connection + Connect right', async () => {
      await open({ mode: 'connect' });

      expect(connectTitle()).toBeInTheDocument();
      expect(savePassword()).not.toBeChecked();
      expect(screen.queryByRole('button', { name: 'Create profile' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Update profile' })).not.toBeInTheDocument();
      const footer = screen.getByRole('button', { name: 'Cancel' }).parentElement as HTMLElement;
      expect(Array.from(footer.querySelectorAll('button')).map(b => b.textContent)).toEqual([
        'Cancel',
        'Test connection',
        'Connect',
      ]);
      expect(connectButton()).toHaveAttribute('type', 'submit');
      expect(testButton()).toHaveAttribute('type', 'button');
      // 3 cỡ giao diện: nhóm nút bên phải không xuống dòng để khỏi tràn ngang modal.
      const rightGroup = testButton().parentElement as HTMLElement;
      expect(rightGroup.style.getPropertyValue('--group-wrap')).toBe('nowrap');
      expect(footer.style.getPropertyValue('--group-wrap')).toBe('nowrap');
    });

    it('show() resolves true after a new connection is connected', async () => {
      callIPCMock.mockResolvedValue(connected() as never);
      const { user, result } = await openAndFill();
      await user.click(connectButton());
      await expect(result).resolves.toBe(true);
    });

    it('has no Save password box for SQLite and ignores it when switching back and forth', async () => {
      const { user } = await open({ mode: 'connect' });
      await pickType(user, 'SQLite');

      await screen.findByLabelText(/^Database file path/);
      expect(screen.queryByRole('checkbox', { name: 'Save password' })).not.toBeInTheDocument();
      expect(testButton()).toBeInTheDocument();

      await pickType(user, 'MySQL');

      expect(await screen.findByRole('checkbox', { name: 'Save password' })).not.toBeChecked();
    });

    it('does not show the keep-password hint', async () => {
      await open({ mode: 'connect' });
      expect(screen.queryByText('Leave empty to keep the saved password.')).not.toBeInTheDocument();
    });

    it.each([
      ['unticked', false],
      ['ticked', true],
    ])(
      'Connect sends the form and Save password %s to ConnectDbWithInput, toasts, stores it and closes',
      async (_n, tick) => {
        callIPCMock.mockResolvedValue(connected({ hasSecret: tick }) as never);
        const { user } = await openAndFill();
        if (tick) await user.click(savePassword());

        await user.click(connectButton());

        await waitFor(() => expect(connectTitle()).not.toBeInTheDocument());
        expect(callIPCMock).toHaveBeenCalledTimes(1);
        expect(callIPCMock).toHaveBeenCalledWith(
          ConnectDbWithInput,
          [
            {
              profile: {
                id: undefined,
                name: 'Prod DB',
                color: expect.any(String),
                provider: 'postgres',
                config: {
                  host: 'db.local',
                  port: 5432,
                  database: 'app',
                  username: 'me',
                  sslMode: 'prefer',
                  caFile: '',
                },
                secret: 'pw',
              },
              savePassword: tick,
            },
          ],
          { signal: expect.any(AbortSignal) }
        );
        expect(toast.success).toHaveBeenCalledWith('Connected to Prod DB');
        expect(useDbProfileStore.getState().dbProfiles['pg-new']).toMatchObject({
          isConnected: true,
          hasSecret: tick,
        });
        expect(confirmShowMock).not.toHaveBeenCalled();
      }
    );

    it('Connect with SQLite sends savePassword=false and only the file path', async () => {
      callIPCMock.mockResolvedValue(sqliteOutput({ name: 'File' }) as never);
      const { user } = await open({ mode: 'connect' });
      await pickType(user, 'SQLite');
      await user.clear(nameInput());
      await user.type(nameInput(), 'File');
      await user.type(await screen.findByLabelText(/^Database file path/), 'C:/data/sample.db');

      await user.click(connectButton());

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Connected to File'));
      expect(callIPCMock).toHaveBeenCalledWith(
        ConnectDbWithInput,
        [
          {
            profile: {
              id: undefined,
              name: 'File',
              color: expect.any(String),
              provider: 'sqlite',
              config: { filePath: 'C:/data/sample.db', readOnly: false },
            },
            savePassword: false,
          },
        ],
        expect.anything()
      );
    });

    it('keeps the modal open, with no toast, when the connection fails', async () => {
      callIPCMock.mockResolvedValue(null);
      const { user } = await openAndFill();

      await user.click(connectButton());

      await waitFor(() =>
        expect(callIPCMock).toHaveBeenCalledWith(ConnectDbWithInput, expect.anything(), expect.anything())
      );
      await waitFor(() => expect(connectButton()).toBeEnabled());
      expect(toast.success).not.toHaveBeenCalled();
      expect(connectTitle()).toBeInTheDocument();
      expect(saved()).toHaveLength(SEEDED);
    });

    it.each([
      ['Connect', () => connectButton()],
      ['Test connection', () => testButton()],
    ])('%s rejects the name of another profile (V000013) without calling the backend', async (_n, button) => {
      const { user } = await openAndFill();
      await user.clear(nameInput());
      await user.click(nameInput());
      await user.paste(' local postgresql ');

      await user.click(button());

      expect(await screen.findByText(/already exists/)).toBeInTheDocument();
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
    });

    it.each([
      ['Connect', () => connectButton()],
      ['Test connection', () => testButton()],
    ])('%s shows the required errors and does not call the backend when the form is empty', async (_n, button) => {
      const { user } = await open({ mode: 'connect' });
      await user.clear(nameInput());

      await user.click(button());

      expect(await screen.findAllByText(/is required/)).toHaveLength(3);
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('Test connection sends the same input to TestDbConnection, toasts and keeps the modal open', async () => {
      callIPCMock.mockResolvedValue(true as never);
      const { user } = await openAndFill();
      await user.click(savePassword());

      await user.click(testButton());

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Connection test succeeded.'));
      expect(callIPCMock).toHaveBeenCalledTimes(1);
      expect(callIPCMock).toHaveBeenCalledWith(
        TestDbConnection,
        [
          expect.objectContaining({
            profile: expect.objectContaining({ id: undefined, name: 'Prod DB', secret: 'pw', provider: 'postgres' }),
            savePassword: true,
          }),
        ],
        { signal: expect.any(AbortSignal) }
      );
      expect(connectTitle()).toBeInTheDocument();
      expect(saved()).toHaveLength(SEEDED);
      await waitFor(() => expect(testButton()).toBeEnabled());
    });

    it('Test connection failure shows no toast and keeps the modal open', async () => {
      callIPCMock.mockResolvedValue(null);
      const { user } = await openAndFill();

      await user.click(testButton());

      await waitFor(() =>
        expect(callIPCMock).toHaveBeenCalledWith(TestDbConnection, expect.anything(), expect.anything())
      );
      await waitFor(() => expect(testButton()).toBeEnabled());
      expect(toast.success).not.toHaveBeenCalled();
      expect(connectTitle()).toBeInTheDocument();
    });

    it('Test connection finishing after the modal was closed aborts the call and shows no toast', async () => {
      let release!: (value: unknown) => void;
      callIPCMock.mockReturnValue(new Promise(resolve => (release = resolve)) as never);
      const { user } = await openAndFill();

      await user.click(testButton());
      await waitFor(() => expect(callIPCMock).toHaveBeenCalledTimes(1));
      const signal = (callIPCMock.mock.calls[0][2] as { signal: AbortSignal }).signal;
      expect(signal.aborted).toBe(false);
      await user.click(screen.getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(connectTitle()).not.toBeInTheDocument());
      expect(signal.aborted).toBe(true);
      await act(async () => release(true));

      expect(toast.success).not.toHaveBeenCalled();
    });

    it('Connect finishing after the modal was closed does not toast', async () => {
      let release!: (value: unknown) => void;
      callIPCMock.mockReturnValue(new Promise(resolve => (release = resolve)) as never);
      const { user } = await openAndFill();

      await user.click(connectButton());
      await waitFor(() => expect(callIPCMock).toHaveBeenCalledTimes(1));
      await user.click(screen.getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(connectTitle()).not.toBeInTheDocument());
      callIPCMock.mockResolvedValue(null);
      await act(async () => release(connected()));

      expect(toast.success).not.toHaveBeenCalled();
      expect(useDbProfileStore.getState().dbProfiles['pg-new']?.isConnected).not.toBe(true);
    });
  });

  describe('connect (saved profile without a password)', () => {
    const profile = pgProfile('mock-pg-local', {
      name: 'Local PostgreSQL',
      config: {
        host: 'localhost',
        port: 5432,
        database: 'postgres',
        username: 'postgres',
        sslMode: 'verify-ca',
        caFile: 'C:/ca.pem',
      },
    });

    it('locks every field except Password and Save password', async () => {
      await open({ profile, mode: 'connect' });

      expect(title('Connect to database')).toBeInTheDocument();
      for (const input of [typeField(), nameInput(), field(/^Profile color/), field(/^Host/), field(/^Port/)]) {
        expect(input).toBeDisabled();
      }
      for (const label of [/^Database(?! type)/, /^Username/, /^SSL mode/, /^CA certificate file/]) {
        expect(field(label)).toBeDisabled();
      }
      expect(screen.getByRole('button', { name: 'Choose file' })).toBeDisabled();
      expect(field(/^Password/)).toBeEnabled();
      expect(screen.getByRole('checkbox', { name: 'Save password' })).toBeEnabled();
      expect(screen.getByRole('checkbox', { name: 'Save password' })).not.toBeChecked();
      expect(nameInput()).toHaveValue('Local PostgreSQL');
      expect(field(/^Host/)).toHaveValue('localhost');
    });

    it('shows no keep-password hint even when the profile has a saved password', async () => {
      await open({ profile: { ...profile, hasSecret: true }, mode: 'connect' });
      expect(screen.queryByText('Leave empty to keep the saved password.')).not.toBeInTheDocument();
    });

    it('connects with the profile id, the typed password and Save password, then toasts and closes', async () => {
      callIPCMock.mockResolvedValue(
        pgOutput({ id: 'mock-pg-local', name: 'Local PostgreSQL', config: profile.config }) as never
      );
      const { user } = await open({ profile, mode: 'connect' });
      await user.click(field(/^Password/));
      await user.paste('pw');
      await user.click(screen.getByRole('checkbox', { name: 'Save password' }));

      await user.click(screen.getByRole('button', { name: 'Connect' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Connected to Local PostgreSQL'));
      expect(callIPCMock).toHaveBeenCalledWith(
        ConnectDbWithInput,
        [
          {
            profile: expect.objectContaining({
              id: 'mock-pg-local',
              name: 'Local PostgreSQL',
              provider: 'postgres',
              secret: 'pw',
            }),
            savePassword: true,
          },
        ],
        expect.anything()
      );
      expect(useDbProfileStore.getState().dbProfiles['mock-pg-local']).toMatchObject({
        isConnected: true,
        hasSecret: true,
      });
      expect(saved()).toHaveLength(SEEDED);
      await waitFor(() => expect(title('Connect to database')).not.toBeInTheDocument());
    });

    it('show() resolves true once the saved profile is connected', async () => {
      callIPCMock.mockResolvedValue(
        pgOutput({ id: 'mock-pg-local', name: 'Local PostgreSQL', config: profile.config }) as never
      );
      const { user, result } = await open({ profile, mode: 'connect' });
      await user.click(field(/^Password/));
      await user.paste('pw');

      await user.click(screen.getByRole('button', { name: 'Connect' }));

      await expect(result).resolves.toBe(true);
    });

    it('show() stays pending while the connect fails, then resolves false when the modal is closed', async () => {
      callIPCMock.mockResolvedValue(null);
      const { user, result, settled } = await open({ profile, mode: 'connect' });
      await user.click(field(/^Password/));
      await user.paste('bad');

      await user.click(screen.getByRole('button', { name: 'Connect' }));
      await flush();
      expect(settled.value).toBeUndefined();
      expect(title('Connect to database')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await expect(result).resolves.toBe(false);
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('show() resolves false when the connect modal of a saved profile is cancelled', async () => {
      const { user, result } = await open({ profile, mode: 'connect' });
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await expect(result).resolves.toBe(false);
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('Test connection sends the profile id and typed password', async () => {
      callIPCMock.mockResolvedValue(true as never);
      const { user } = await open({ profile, mode: 'connect' });
      await user.click(field(/^Password/));
      await user.paste('pw');

      await user.click(screen.getByRole('button', { name: 'Test connection' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Connection test succeeded.'));
      expect(callIPCMock).toHaveBeenCalledWith(
        TestDbConnection,
        [
          {
            profile: expect.objectContaining({ id: 'mock-pg-local', secret: 'pw' }),
            savePassword: false,
          },
        ],
        expect.anything()
      );
      expect(title('Connect to database')).toBeInTheDocument();
    });

    it('does not run a second connect for the same profile while one is in flight', async () => {
      let release!: (value: unknown) => void;
      callIPCMock.mockReturnValue(new Promise(resolve => (release = resolve)) as never);
      useDbProfileStore.setState({ busy: { 'mock-pg-local': true } });
      const { user } = await open({ profile, mode: 'connect' });

      await user.click(screen.getByRole('button', { name: 'Connect' }));

      await waitFor(() => expect(screen.getByRole('button', { name: 'Connect' })).toBeEnabled());
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
      expect(title('Connect to database')).toBeInTheDocument();
      release(null);
    });
  });

  describe('body scroll layout', () => {
    const MAX_HEIGHT = 'calc(100dvh - 2 * var(--modal-y-offset) - 6.5rem)';
    const bodyOf = () => nameInput().closest<HTMLElement>('.mantine-Modal-body') as HTMLElement;

    it.each([
      ['create', undefined, 'Create profile'],
      ['edit', { profile: stagingPg }, 'Update profile'],
      ['connect', { mode: 'connect' as const }, 'Connect'],
    ])('%s: only the body scrolls, capped by the viewport minus the modal chrome', async (_mode, props, action) => {
      await open(props as Props);

      const body = bodyOf();
      expect(body).not.toBeNull();
      expect(body.style.overflow).toBe('auto');
      expect(body.style.maxHeight).toBe(MAX_HEIGHT);
      // Header và footer cố định nên nút hành động nằm ngoài vùng cuộn.
      const button = screen.getByRole('button', { name: action });
      expect(body).not.toContainElement(button);
      expect(body.parentElement).toContainElement(button);
    });
  });

  describe('dismiss', () => {
    it('Cancel closes without saving and resolves false', async () => {
      const { user, result } = await open();

      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      await expect(result).resolves.toBe(false);
      expect(saved()).toHaveLength(SEEDED);
      await waitFor(() => expect(title('Create database profile')).not.toBeInTheDocument());
    });

    it('the close button closes the modal and resolves false', async () => {
      const { user, result } = await open();

      await user.click(screen.getByRole('button', { name: 'Close' }));

      await expect(result).resolves.toBe(false);
    });
  });

  it('SP-22 F7: fills the connect footer', async () => {
    await open({ profile: stagingPg, mode: 'connect' });

    expect(fillsByName('Cancel', 'Test connection', 'Connect')).toEqual({
      Cancel: 'red',
      'Test connection': 'blue',
      Connect: 'blue',
    });
  });

  it('SP-22 F7: fills the create footer', async () => {
    await open();

    expect(fillsByName('Cancel', 'Create profile')).toEqual({ Cancel: 'red', 'Create profile': 'green' });
  });

  it('SP-22 F7: fills Update profile green', async () => {
    await open({ profile: stagingPg });

    expect(fillsByName('Update profile')).toEqual({ 'Update profile': 'green' });
  });

  it('SP-22 F7: fills the CA file picker gray', async () => {
    const { user } = await open();
    await user.click(field(/^SSL mode/));
    await user.click(await screen.findByRole('option', { name: 'Verify CA', hidden: true }));

    expect(fillsByName('Choose file')).toEqual({ 'Choose file': 'gray' });
  });

  it('SP-22 F7: fills the database file picker gray', async () => {
    const { user } = await open();
    await pickType(user, 'SQLite');
    await screen.findByLabelText(/^Database file path/);

    expect(fillsByName('Choose file')).toEqual({ 'Choose file': 'gray' });
  });
});
