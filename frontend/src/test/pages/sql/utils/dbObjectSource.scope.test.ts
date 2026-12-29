import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import {
  buildDatabaseNodes,
  buildTreeNodes,
  countTableRows,
  databaseNodeValue,
  listTableStats,
  scopeOfNode,
} from '@/pages/sql/utils/dbObjectSource';

const ipc = vi.hoisted(() => ({ ListTableStats: vi.fn(), CountTableRows: vi.fn() }));

vi.mock('@wails/S3Browser/internal/handlers/dbhandler', async importOriginal => ({
  ...(await importOriginal<object>()),
  ...ipc,
}));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), showOutputMessages: vi.fn() }));

const callIPCMock = vi.mocked(callIPC);

const SEP = '\u001f';
const path = (...parts: string[]) => parts.join(SEP);
const schemaData = (name: string, tables: string[]) => ({ name, tables, views: [], indexes: [], triggers: [] });

type Provider = 'postgres' | 'mysql' | 'mariadb' | 'mongodb' | 'sqlserver';

const multiTree = (id: string, provider: Provider) => {
  const databases = ['app', 'shop'];
  const dbs = { app: { status: 'ready' as const, schemas: [schemaData('public', ['users'])] } };
  return {
    status: 'ready' as const,
    provider,
    nodes: buildDatabaseNodes(id, databases, dbs, provider),
    databases,
    dbs,
  };
};

const trees = {
  pg: multiTree('pg', 'postgres'),
  ms: multiTree('ms', 'sqlserver'),
  my: multiTree('my', 'mysql'),
  maria: multiTree('maria', 'mariadb'),
  mongo: multiTree('mongo', 'mongodb'),
  lite: {
    status: 'ready' as const,
    provider: 'sqlite' as const,
    nodes: buildTreeNodes('lite', null, [schemaData('main', ['users'])], false, 'sqlite'),
    databases: [],
    dbs: {},
  },
};

const scope = (value: string) => scopeOfNode(value, trees);

describe('F3 step 1: scopeOfNode', () => {
  it.each(['pg', 'ms'])('%s database node means the whole database', id => {
    const result = scope(databaseNodeValue(id, 'app'));

    expect(result).toMatchObject({ profileId: id, database: 'app', ready: true });
    expect(result?.schema || '').toBe('');
  });

  it.each([
    ['schema node', path('pg', 'app', 'public')],
    ['group node', path('pg', 'app', 'public', 'tables')],
    ['table node', path('pg', 'app', 'public', 'tables', 'users')],
  ])('PostgreSQL %s means that schema', (_name, value) => {
    expect(scope(value)).toMatchObject({
      profileId: 'pg',
      provider: 'postgres',
      database: 'app',
      schema: 'public',
      ready: true,
    });
  });

  it.each(['my', 'maria', 'mongo'])('%s has no schema level: any node means the whole database', id => {
    const group = id === 'mongo' ? 'collections' : 'tables';

    for (const value of [databaseNodeValue(id, 'app'), path(id, 'app', 'public', group, 'users')]) {
      const result = scope(value);
      expect(result).toMatchObject({ profileId: id, database: 'app', ready: true });
      expect(result?.schema || '').toBe('');
    }
  });

  it.each([path('lite', '', 'main'), path('lite', '', 'main', 'tables', 'users')])(
    'SQLite node %s has no database',
    value => {
      const result = scope(value);

      expect(result).toMatchObject({ profileId: 'lite', provider: 'sqlite', ready: true });
      expect(result?.database ?? null).toBeNull();
    }
  );

  it('a database that is not open is not ready', () => {
    expect(scope(databaseNodeValue('pg', 'shop'))).toMatchObject({ database: 'shop', ready: false });
  });

  it('a tree that is still loading is not ready', () => {
    const loading = { ...trees, lite: { ...trees.lite, status: 'loading' as const } };

    expect(scopeOfNode(path('lite', '', 'main'), loading)).toMatchObject({ ready: false });
  });

  it('a removed tree gives no scope', () => {
    expect(scopeOfNode(databaseNodeValue('gone', 'app'), trees)).toBeNull();
  });
});

describe('F3 step 2: backend requests', () => {
  const signal = new AbortController().signal;

  beforeEach(() => {
    callIPCMock.mockReset();
  });

  const pgScope = () => scope(path('pg', 'app', 'public'))!;

  it('listTableStats sends the scope and returns the tables', async () => {
    const tables = [{ schema: 'public', name: 'users', rows: 1, bytes: null, comment: null }];
    callIPCMock.mockResolvedValue({ tables } as never);

    await expect(listTableStats(pgScope(), signal)).resolves.toEqual(tables);
    expect(callIPCMock).toHaveBeenCalledWith(
      ipc.ListTableStats,
      [expect.objectContaining({ profileId: 'pg', database: 'app', schema: 'public' })],
      expect.objectContaining({ signal })
    );
  });

  it('listTableStats returns null when the call fails or is cancelled', async () => {
    callIPCMock.mockResolvedValue(null as never);

    await expect(listTableStats(pgScope(), signal)).resolves.toBeNull();
  });

  it.each([
    ['a successful answer whose zero body was omitted', undefined, 0],
    ['a failed or cancelled call', null, null],
  ])('countTableRows after %s', async (_name, answer, expected) => {
    callIPCMock.mockResolvedValue(answer as never);
    const table = { schema: 'public', name: 'nothing', rows: null, bytes: null, comment: null };

    await expect(countTableRows(pgScope(), table as never, signal)).resolves.toBe(expected);
  });

  it('countTableRows sends the objects tab id and returns the number', async () => {
    callIPCMock.mockResolvedValue(0 as never);
    const table = { schema: 'public', name: 'users', rows: null, bytes: null, comment: null };

    await expect(countTableRows(pgScope(), table as never, signal)).resolves.toBe(0);
    expect(callIPCMock).toHaveBeenCalledWith(
      ipc.CountTableRows,
      [expect.objectContaining({ profileId: 'pg', database: 'app', schema: 'public', tabId: 'objects' })],
      expect.objectContaining({ signal })
    );
  });
});
