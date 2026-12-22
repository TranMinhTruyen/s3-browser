import type { DbProfileOutput } from '@wails/S3Browser/models';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { pgProfile } from '@/test/_helpers/dbProfiles';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({}));

const store = () => useDbProfileStore.getState();

const output = (id: string, extra: Record<string, unknown> = {}) =>
  ({
    id,
    name: `${id}-name`,
    color: '#fff',
    provider: 'mysql',
    config: { host: 'db', port: 3306, database: 'shop', username: 'app' },
    hasSecret: true,
    ...extra,
  }) as unknown as DbProfileOutput;

describe('dbProfileStore.addImported (R2)', () => {
  beforeEach(() => {
    store().reset();
  });

  it('adds the imported profile as not connected, with its backend fields', () => {
    store().addImported(output('i1'));

    expect(store().dbProfiles.i1).toEqual({
      id: 'i1',
      name: 'i1-name',
      color: '#fff',
      provider: 'mysql',
      config: { host: 'db', port: 3306, database: 'shop', username: 'app' },
      hasSecret: true,
      isConnected: false,
    });
  });

  it('keeps existing profiles and their connection state, and appends the new one last', () => {
    useDbProfileStore.setState({ dbProfiles: { a: pgProfile('a', { isConnected: true }) } });

    store().addImported(output('i1'));

    expect(Object.keys(store().dbProfiles)).toEqual(['a', 'i1']);
    expect(store().dbProfiles.a?.isConnected).toBe(true);
    expect(store().dbProfiles.i1?.isConnected).toBe(false);
  });

  it('does not share the config object with the backend output', () => {
    const out = output('i1');
    store().addImported(out);

    expect(store().dbProfiles.i1?.config).not.toBe(out.config);
  });
});
