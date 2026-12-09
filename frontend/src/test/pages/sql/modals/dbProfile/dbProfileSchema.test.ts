import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE_COLOR } from '@/components/modals/modalColors';
import {
  CA_FILE_MODES,
  createDbProfileSchema,
  type DbProfileForm,
  DEFAULT_PORTS,
  getDefaultDbProfileForm,
  PROVIDERS,
  SSL_MODES,
  toConnectDbInput,
  toDbProfileInput,
  toFormValues,
} from '@/pages/sql/modals/dbProfile/dbProfileSchema';
import type { DbProfile } from '@/pages/sql/stores/dbProfileStore';

const pg = (extra: Partial<DbProfileForm> = {}): DbProfileForm => ({
  ...getDefaultDbProfileForm('Main'),
  host: 'localhost',
  database: 'app',
  username: 'me',
  ...extra,
});

/** Ánh xạ từ trường sang thông báo lỗi trong `values`. */
const errors = (values: DbProfileForm, taken = false) => {
  const result = createDbProfileSchema(() => taken).safeParse(values);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map(i => [String(i.path[0]), i.message]));
};

describe('getDefaultDbProfileForm', () => {
  it('is an empty PostgreSQL form with the default port, color and "prefer" SSL', () => {
    expect(getDefaultDbProfileForm('X')).toEqual({
      name: 'X',
      color: DEFAULT_PROFILE_COLOR,
      provider: 'postgres',
      host: '',
      port: 5432,
      database: '',
      username: '',
      password: '',
      sslMode: 'prefer',
      caFile: '',
      filePath: '',
      readOnly: false,
      savePassword: false,
    });
  });
});

describe('SSL_MODES', () => {
  it('lists the six PostgreSQL modes', () => {
    expect(SSL_MODES).toEqual(['disable', 'allow', 'prefer', 'require', 'verify-ca', 'verify-full']);
  });
});

describe('CA_FILE_MODES', () => {
  it('lists the modes that verify the server certificate', () => {
    expect(CA_FILE_MODES).toEqual(['verify-ca', 'verify-full']);
  });
});

describe('PROVIDERS / DEFAULT_PORTS', () => {
  it('lists the providers in display order', () => {
    expect(PROVIDERS).toEqual(['postgres', 'mysql', 'mariadb', 'sqlserver', 'sqlite', 'mongodb', 'redis']);
  });

  it('gives each network provider its default port', () => {
    expect(DEFAULT_PORTS).toEqual({
      postgres: 5432,
      mysql: 3306,
      mariadb: 3306,
      sqlserver: 1433,
      mongodb: 27017,
      redis: 6379,
    });
  });
});

describe('createDbProfileSchema', () => {
  it('accepts a complete PostgreSQL form', () => {
    expect(errors(pg())).toEqual({});
  });

  it('accepts a complete SQLite form without PostgreSQL fields', () => {
    expect(errors(pg({ provider: 'sqlite', host: '', database: '', username: '', filePath: 'C:/a.db' }))).toEqual({});
  });

  it('requires a non-blank name (trimmed)', () => {
    expect(errors(pg({ name: '   ' }))).toEqual({ name: 'V000001' });
  });

  it('reports a name already used by another profile', () => {
    expect(errors(pg(), true)).toEqual({ name: 'V000013' });
  });

  it('passes the trimmed name to isNameTaken', () => {
    const seen: string[] = [];
    createDbProfileSchema(name => {
      seen.push(name);
      return false;
    }).safeParse(pg({ name: '  Main  ' }));
    expect(seen).toEqual(['Main']);
  });

  it.each(['host', 'username'] as const)('requires %s for PostgreSQL', field => {
    expect(errors(pg({ [field]: ' ' }))).toEqual({ [field]: 'V000001' });
  });

  it('does not require the database for PostgreSQL', () => {
    expect(errors(pg({ database: '' }))).toEqual({});
    expect(errors(pg({ database: '   ' }))).toEqual({});
  });

  it.each(['mysql', 'mariadb', 'sqlserver'] as const)(
    'accepts a complete %s form and requires host and username',
    provider => {
      expect(errors(pg({ provider }))).toEqual({});
      expect(errors(pg({ provider, host: ' ', username: '' }))).toEqual({ host: 'V000001', username: 'V000001' });
    }
  );

  it('rejects an unknown provider', () => {
    expect(Object.keys(errors(pg({ provider: 'oracle' as never })))).toContain('provider');
  });

  it('requires the file path for SQLite and ignores the PostgreSQL fields', () => {
    expect(errors(pg({ provider: 'sqlite', host: '', filePath: ' ' }))).toEqual({ filePath: 'V000001' });
  });

  it('does not require the PostgreSQL fields to be empty for SQLite', () => {
    expect(errors(pg({ provider: 'sqlite', port: '', filePath: 'a.db' }))).toEqual({});
  });

  it.each([
    ['an empty port', '', 'V000001'],
    ['port 0', 0, 'V000003:1,65535'],
    ['port 65536', 65536, 'V000003:1,65535'],
    ['a negative port', -1, 'V000003:1,65535'],
    ['a decimal port', 5432.5, 'V000003:1,65535'],
    ['a non numeric port', 'abc', 'V000003:1,65535'],
  ])('rejects %s', (_n, port, message) => {
    expect(errors(pg({ port }))).toEqual({ port: message });
  });

  it.each([1, 65535, '5432'])('accepts port %j', port => {
    expect(errors(pg({ port }))).toEqual({});
  });

  describe('MongoDB and Redis', () => {
    it.each(['mongodb', 'redis'] as const)('accepts %s without a username but still requires the host', provider => {
      expect(errors(pg({ provider, username: '', database: '' }))).toEqual({});
      expect(errors(pg({ provider, username: '', database: '', host: ' ' }))).toEqual({ host: 'V000001' });
    });

    it.each(['postgres', 'mysql', 'mariadb', 'sqlserver'] as const)('still requires a username for %s', provider => {
      expect(errors(pg({ provider, username: '' }))).toEqual({ username: 'V000001' });
    });

    it.each(['', '0', '15', '65535', '007', ' 3 '])('accepts the Redis database %j', database => {
      expect(errors(pg({ provider: 'redis', database }))).toEqual({});
    });

    it.each(['x', '-1', '1.5', '65536', '1e3'])('rejects the Redis database %j', database => {
      expect(errors(pg({ provider: 'redis', database }))).toEqual({ database: 'V000003:0,65535' });
    });

    it('does not check the database number for MongoDB and PostgreSQL', () => {
      expect(errors(pg({ provider: 'mongodb', database: 'admin' }))).toEqual({});
      expect(errors(pg({ database: 'x' }))).toEqual({});
    });

    it('reports a bad Redis database together with a bad port', () => {
      expect(errors(pg({ provider: 'redis', database: 'x', port: 0 }))).toEqual({
        database: 'V000003:0,65535',
        port: 'V000003:1,65535',
      });
    });
  });
});

describe('toFormValues', () => {
  const saved: DbProfile = {
    id: 'p1',
    name: 'N',
    color: '#fff',
    provider: 'postgres',
    config: { host: 'h', port: 6543, database: 'd', username: 'u', sslMode: 'require' },
    hasSecret: true,
    isConnected: true,
  };

  it('copies the profile values and never loads the password', () => {
    expect(toFormValues(saved)).toEqual({
      name: 'N',
      color: '#fff',
      provider: 'postgres',
      host: 'h',
      port: 6543,
      database: 'd',
      username: 'u',
      password: '',
      sslMode: 'require',
      caFile: '',
      filePath: '',
      readOnly: false,
      savePassword: false,
    });
  });

  it.each([
    ['mysql', 3306],
    ['mariadb', 3306],
    ['sqlserver', 1433],
    ['postgres', 5432],
    ['mongodb', 27017],
    ['redis', 6379],
  ] as const)('uses the default port of %s when the profile has none', (provider, port) => {
    expect(toFormValues({ ...saved, provider, config: { host: 'h' } }).port).toBe(port);
  });

  it('keeps the saved port of a MySQL profile', () => {
    expect(toFormValues({ ...saved, provider: 'mysql', config: { host: 'h', port: 13306 } })).toMatchObject({
      provider: 'mysql',
      port: 13306,
    });
  });

  it('reads the CA file of the profile', () => {
    expect(toFormValues({ ...saved, config: { ...saved.config, caFile: 'C:/ca.pem' } }).caFile).toBe('C:/ca.pem');
  });

  it('reads the SQLite file path and read-only flag, with the default port and SSL mode', () => {
    expect(
      toFormValues({ ...saved, provider: 'sqlite', config: { filePath: 'C:/a.db', readOnly: true } })
    ).toMatchObject({
      provider: 'sqlite',
      filePath: 'C:/a.db',
      readOnly: true,
      host: '',
      port: 5432,
      sslMode: 'prefer',
    });
  });

  it('falls back to empty values for an empty config', () => {
    expect(toFormValues({ ...saved, config: {} })).toMatchObject({
      host: '',
      port: 5432,
      database: '',
      username: '',
      sslMode: 'prefer',
      filePath: '',
      readOnly: false,
    });
  });
});

describe('toDbProfileInput', () => {
  it('sends only the PostgreSQL config (trimmed, port as number) and the password as secret', () => {
    const values = pg({
      name: ' N ',
      host: ' h ',
      database: ' d ',
      username: ' u ',
      password: ' pw ',
      port: '6543',
      sslMode: 'verify-full',
      filePath: 'leftover.db',
      readOnly: true,
    });
    expect(toDbProfileInput(values, 'id1')).toEqual({
      id: 'id1',
      name: 'N',
      color: DEFAULT_PROFILE_COLOR,
      provider: 'postgres',
      config: { host: 'h', port: 6543, database: 'd', username: 'u', sslMode: 'verify-full', caFile: '' },
      secret: ' pw ',
    });
  });

  it('sends a MySQL profile through the network branch', () => {
    const input = toDbProfileInput(
      pg({ provider: 'mysql', port: 3306, password: 'pw', filePath: 'leftover.db' }),
      'id4'
    );
    expect(input).toEqual({
      id: 'id4',
      name: 'Main',
      color: DEFAULT_PROFILE_COLOR,
      provider: 'mysql',
      config: { host: 'localhost', port: 3306, database: 'app', username: 'me', sslMode: 'prefer', caFile: '' },
      secret: 'pw',
    });
  });

  it.each(['mongodb', 'redis'] as const)(
    'sends a %s profile through the network branch with an empty username',
    provider => {
      const input = toDbProfileInput(pg({ provider, username: '', database: '0', port: 6379, password: 'pw' }), 'id5');
      expect(input).toMatchObject({
        id: 'id5',
        provider,
        config: { host: 'localhost', port: 6379, database: '0', username: '' },
        secret: 'pw',
      });
    }
  );

  it.each(['mariadb', 'sqlserver'] as const)('keeps the provider %s and sends a secret', provider => {
    const input = toDbProfileInput(pg({ provider }));
    expect(input.provider).toBe(provider);
    expect(input.secret).toBe('');
  });

  it.each(['verify-ca', 'verify-full'] as const)('sends the trimmed CA file for %s', sslMode => {
    const input = toDbProfileInput(pg({ sslMode, caFile: ' C:/ca.pem ' }));
    expect(input.config.caFile).toBe('C:/ca.pem');
  });

  it.each(['disable', 'allow', 'prefer', 'require'] as const)(
    'sends no CA file for %s even if one is typed',
    sslMode => {
      expect(toDbProfileInput(pg({ sslMode, caFile: 'C:/ca.pem' })).config.caFile).toBe('');
    }
  );

  it('sends only the file path (trimmed) and read-only flag for SQLite, without a secret', () => {
    const values = pg({ provider: 'sqlite', filePath: ' C:/a.db ', password: 'secret', sslMode: 'require' });
    const input = toDbProfileInput(values, 'id2');
    expect(input).toEqual({
      id: 'id2',
      name: 'Main',
      color: DEFAULT_PROFILE_COLOR,
      provider: 'sqlite',
      config: { filePath: 'C:/a.db', readOnly: false },
    });
    expect('secret' in input).toBe(false);
  });

  it('leaves the id undefined when creating', () => {
    expect(toDbProfileInput(pg()).id).toBeUndefined();
  });

  it('keeps the read-only flag for SQLite', () => {
    const values = pg({ provider: 'sqlite', filePath: 'C:/a.db', readOnly: true });
    expect(toDbProfileInput(values, 'id3').config.readOnly).toBe(true);
  });
});

describe('read-only flag', () => {
  it('is carried between the form and a saved SQLite profile', () => {
    const input = toDbProfileInput(pg({ provider: 'sqlite', filePath: 'C:/a.db', readOnly: true }), 'id5');
    const saved: DbProfile = {
      id: 'id5',
      name: input.name ?? '',
      color: input.color ?? '',
      provider: 'sqlite',
      config: input.config,
      hasSecret: false,
      isConnected: false,
    };
    expect(toFormValues(saved).readOnly).toBe(true);
  });

  it('does not affect validation', () => {
    expect(errors(pg({ provider: 'sqlite', filePath: 'C:/a.db', readOnly: true }))).toEqual({});
  });
});

describe('toConnectDbInput', () => {
  it.each([true, false])(
    'carries savePassword=%s for a network profile and the profile input with the id',
    savePassword => {
      const values = pg({ password: 'pw', savePassword });
      expect(toConnectDbInput(values, 'id9')).toEqual({ profile: toDbProfileInput(values, 'id9'), savePassword });
      expect(toConnectDbInput(values, 'id9').profile.id).toBe('id9');
    }
  );

  it('leaves the profile id undefined when connecting with new data', () => {
    expect(toConnectDbInput(pg()).profile.id).toBeUndefined();
  });

  it('forces savePassword=false for SQLite even when the form has it ticked', () => {
    const values = pg({ provider: 'sqlite', filePath: 'C:/a.db', savePassword: true });
    expect(toConnectDbInput(values).savePassword).toBe(false);
  });

  it('does not add a savePassword field to the profile input (RG-F16-02)', () => {
    expect('savePassword' in toDbProfileInput(pg({ savePassword: true }))).toBe(false);
  });
});
