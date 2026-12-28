import {
  CloseDatabase,
  GetSchemaTree,
  ListDatabases,
  OpenDatabase,
} from '@wails/S3Browser/internal/handlers/dbhandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { pgProfile, toProfileMap } from '@/test/_helpers/dbProfiles';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  GetSchemaMetadata: vi.fn(),
  GetSchemaTree: vi.fn(),
  ListDatabases: vi.fn(),
  OpenDatabase: vi.fn(),
  CloseDatabase: vi.fn(),
}));

const callIPCMock = vi.mocked(callIPC);
const tree = () => useDbTreeStore.getState();
const SEP = '\u001f';
const path = (...parts: string[]) => parts.join(SEP);
const flush = () => new Promise<void>(resolve => queueMicrotask(resolve));
/** Chờ mọi lượt tải nối tiếp (openDatabase không được await trong openProfile) chạy xong. */
const settle = async () => {
  for (let i = 0; i < 20; i++) await flush();
};

const publicSchema = { name: 'public', tables: ['users'], views: ['v1'], indexes: [], triggers: [] };
const pg = (id: string) =>
  pgProfile(id, {
    isConnected: true,
    config: { host: 'h', port: 1, database: 'app', username: 'u', sslMode: 'prefer' },
  });

const group = (profile: string, database: string) => path(profile, database, 'public', 'tables');

/** Backend giả: hai database `app`, `app2`; `closeAccepted` là kết quả của CloseDatabase. */
const backend = { closeAccepted: true };

beforeEach(() => {
  vi.clearAllMocks();
  useDbTreeStore.getState().reset();
  useDbProfileStore.setState({ dbProfiles: toProfileMap(pg('pg'), pg('pg2')) });
  backend.closeAccepted = true;
  callIPCMock.mockImplementation((async (binding: unknown) => {
    if (binding === ListDatabases) return { databases: ['app', 'app2'] };
    if (binding === GetSchemaTree) return { schemas: [publicSchema] };
    if (binding === OpenDatabase) return true;
    if (binding === CloseDatabase) return backend.closeAccepted || null;
    return null;
  }) as never);
});

/** Mở hai profile, mở thêm `app2` của `pg`, mở rộng một nhóm và chọn một bảng. */
async function openTwoProfiles() {
  await tree().openProfile('pg');
  await tree().openProfile('pg2');
  await settle();
  await tree().openDatabase('pg', 'app2');
  tree().toggleNode(group('pg', 'app'));
  tree().toggleNode(group('pg', 'app2'));
  tree().toggleNode(group('pg2', 'app'));
  tree().selectNode(path(group('pg', 'app2'), 'users'));
}

describe('RG-F1-02 dbTreeStore keeps its old behaviour with two opened profiles', () => {
  it('opens both trees with their login database ready and expanded', async () => {
    await tree().openProfile('pg');
    await tree().openProfile('pg2');
    await settle();

    expect(tree().opened).toEqual({ pg: true, pg2: true });
    for (const id of ['pg', 'pg2']) {
      expect(tree().trees[id]?.status).toBe('ready');
      expect(tree().trees[id]?.databases).toEqual(['app', 'app2']);
      expect(tree().trees[id]?.dbs.app?.status).toBe('ready');
      expect(tree().trees[id]?.dbs.app2).toBeUndefined();
      expect(tree().expanded[path(id, 'app')]).toBe(true);
    }
  });

  it('closing a database drops only its entry, expanded nodes and selection', async () => {
    await openTwoProfiles();

    expect(await tree().closeDatabase('pg', 'app2')).toBe(true);

    expect(tree().trees.pg?.dbs.app2).toBeUndefined();
    expect(tree().trees.pg?.dbs.app?.status).toBe('ready');
    expect(tree().selected).toBeNull();
    expect(Object.keys(tree().expanded).sort()).toEqual(
      [path('pg', 'app'), group('pg', 'app'), path('pg2', 'app'), group('pg2', 'app')].sort()
    );
  });

  it('keeps everything when the backend refuses to close', async () => {
    await openTwoProfiles();
    const before = { expanded: tree().expanded, selected: tree().selected };
    backend.closeAccepted = false;

    expect(await tree().closeDatabase('pg', 'app2')).toBe(false);

    expect(tree().trees.pg?.dbs.app2?.status).toBe('ready');
    expect(tree().expanded).toEqual(before.expanded);
    expect(tree().selected).toBe(before.selected);
  });

  it('closing and reopening the accordion keeps the tree', async () => {
    await openTwoProfiles();
    const before = { trees: tree().trees, expanded: tree().expanded, selected: tree().selected };
    callIPCMock.mockClear();

    tree().closeProfile('pg');
    expect(tree().opened).toEqual({ pg2: true });
    await tree().openProfile('pg');

    expect(tree().trees).toBe(before.trees);
    expect(tree().expanded).toBe(before.expanded);
    expect(tree().selected).toBe(before.selected);
    expect(callIPCMock).not.toHaveBeenCalled();
  });

  it('refresh keeps expanded, selected and the opened databases', async () => {
    await openTwoProfiles();
    const before = { expanded: { ...tree().expanded }, selected: tree().selected };

    await tree().refreshProfile('pg');

    expect(tree().expanded).toEqual(before.expanded);
    expect(tree().selected).toBe(before.selected);
    expect(tree().trees.pg?.dbs.app?.status).toBe('ready');
    expect(tree().trees.pg?.dbs.app2?.status).toBe('ready');
  });

  it('dropping a profile removes only its own state', async () => {
    await openTwoProfiles();

    tree().dropProfile('pg');

    expect(tree().opened).toEqual({ pg2: true });
    expect(tree().trees.pg).toBeUndefined();
    expect(tree().trees.pg2?.status).toBe('ready');
    expect(tree().selected).toBeNull();
    expect(Object.keys(tree().expanded).sort()).toEqual([path('pg2', 'app'), group('pg2', 'app')].sort());
  });
});

describe('F1 step 1: filter text per group node', () => {
  const APP = group('pg', 'app');
  const APP2 = group('pg', 'app2');
  const OTHER = group('pg2', 'app');

  const setAll = async () => {
    await openTwoProfiles();
    tree().setFilter(APP, 'us');
    tree().setFilter(APP2, 'ord');
    tree().setFilter(OTHER, 'log');
  };

  it('keeps one text per group and deletes the key when the text is empty', () => {
    tree().setFilter(APP, 'us');
    tree().setFilter(APP2, 'ord');
    tree().setFilter(APP, 'use');
    expect(tree().filters).toEqual({ [APP]: 'use', [APP2]: 'ord' });

    tree().setFilter(APP, '');

    expect(tree().filters).toEqual({ [APP2]: 'ord' });
    expect(Object.hasOwn(tree().filters, APP)).toBe(false);
  });

  it('closeDatabase deletes only the texts of that database, not of a database with the same prefix', async () => {
    await setAll();

    await tree().closeDatabase('pg', 'app');

    expect(tree().filters).toEqual({ [APP2]: 'ord', [OTHER]: 'log' });
  });

  it('keeps every text when the backend refuses to close the database', async () => {
    await setAll();
    backend.closeAccepted = false;

    await tree().closeDatabase('pg', 'app');

    expect(tree().filters).toEqual({ [APP]: 'us', [APP2]: 'ord', [OTHER]: 'log' });
  });

  it('dropProfile deletes only the texts of that profile, not of a profile with the same prefix', async () => {
    await setAll();

    tree().dropProfile('pg');

    expect(tree().filters).toEqual({ [OTHER]: 'log' });
  });

  it('toggleNode, closeProfile and refreshProfile keep the texts', async () => {
    await setAll();

    tree().toggleNode(APP);
    tree().toggleNode(path('pg', 'app'));
    tree().closeProfile('pg');
    await tree().openProfile('pg');
    await tree().refreshProfile('pg');

    expect(tree().filters).toEqual({ [APP]: 'us', [APP2]: 'ord', [OTHER]: 'log' });
  });

  it('reset clears the texts', () => {
    tree().setFilter(APP, 'us');

    tree().reset();

    expect(tree().filters).toEqual({});
  });
});
