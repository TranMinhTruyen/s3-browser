import type { SchemaMetadataOutput } from '@wails/S3Browser/models';
import { describe, expect, it } from 'vitest';
import type { Provider } from '@/pages/sql/stores/dbProfileStore';
import { hintKey, isSchemaChange, toSqlHints } from '@/pages/sql/utils/hintMetadata';

type Col = { name: string; type: string };
type Tbl = { name: string; view?: boolean; columns?: Col[] };
const meta = (...schemas: { name: string; tables: Tbl[] }[]) =>
  ({
    schemas: schemas.map(s => ({
      name: s.name,
      tables: s.tables.map(t => ({ view: false, columns: [], ...t })),
    })),
    commands: [],
  }) as unknown as SchemaMetadataOutput;

type Node = { self: Record<string, unknown>; children: Record<string, Node> | Record<string, unknown>[] };
const nsOf = (m: SchemaMetadataOutput, provider: Provider) => toSqlHints(m, provider).namespace as Record<string, Node>;

describe('hintKey', () => {
  it.each([
    ['p1', 'postgres', 'app', 'p1|app'],
    ['p1', 'sqlite', null, 'p1|'],
    ['p1', 'mongodb', 'admin', 'p1|admin'],
    ['p1', 'redis', '5', 'p1|'],
    ['p1', 'redis', null, 'p1|'],
  ] as const)('%s %s %s -> %s', (id, provider, db, expected) => {
    expect(hintKey(id, provider, db)).toBe(expected);
  });
});

describe('isSchemaChange', () => {
  it.each([
    ['postgres', 'CREATE TABLE t (a int)', true],
    ['postgres', 'create table t (a int)', true],
    ['postgres', 'Alter table t add c int', true],
    ['postgres', 'DROP VIEW v', true],
    ['mysql', 'rename table a to b', true],
    ['postgres', '  \n  create index i on t(a)', true],
    ['postgres', '-- add a table\ncreate table t (a int)', true],
    ['postgres', '/* note */ drop table t', true],
    ['postgres', '/* a */ -- b\n /* c */ alter table t add c int', true],
    ['sqlserver', "exec sp_rename 'a', 'b'", true],
    ['sqlserver', "EXEC SP_RENAME 'a', 'b'", true],
    ['postgres', 'select 1', false],
    ['postgres', 'insert into created values (1)', false],
    ['postgres', 'select * from t -- drop table t', false],
    ['postgres', "update t set a = 'create'", false],
    ['sqlite', 'creates', false],
    ['postgres', '', false],
  ] as const)('%s: %j -> %s', (provider, sql, expected) => {
    expect(isSchemaChange(provider, sql)).toBe(expected);
  });

  it.each([
    ['{ create: "c" }', true],
    ['{"create": "c"}', true],
    ["{ 'drop' : 'c' }", true],
    ['{ renameCollection: "a.b", to: "a.c" }', true],
    ['{ dropDatabase: 1 }', true],
    ['db.runCommand({ create: "c" })', true],
    ['db.runCommand({"drop":"c"})', true],
    ['db.createCollection("c")', true],
    ['db . dropDatabase()', true],
    ['db.users.drop()', true],
    ['db.a.b.drop()', true],
    ['db.getCollection("my-coll").drop()', true],
    ["db.getCollection('x').drop()", true],
    ['// comment\ndb.users.drop()', true],
    ['db.users.find({})', false],
    ['db.users.insertOne({ create: 1 })', false],
    ['{ find: "a" }', false],
    ['{ ping: 1 }', false],
    ['db.runCommand({ ping: 1 })', false],
    ['db.users.dropIndex("a")', false],
    ['', false],
  ])('mongodb: %j -> %s', (sql, expected) => {
    expect(isSchemaChange('mongodb', sql)).toBe(expected);
  });

  it.each(['create table t', 'db.a.drop()', 'DROP', ''])('redis never changes the schema: %j', sql => {
    expect(isSchemaChange('redis', sql)).toBe(false);
  });
});

describe('toSqlHints', () => {
  it.each([
    ['sqlite', 'main'],
    ['postgres', 'public'],
    ['sqlserver', 'dbo'],
    ['mysql', 'first'],
    ['mariadb', 'first'],
    ['mongodb', undefined],
    ['redis', undefined],
  ] as const)('default schema of %s is %s', (provider, expected) => {
    const m = meta({ name: 'first', tables: [] }, { name: 'second', tables: [] });
    expect(toSqlHints(m, provider).defaultSchema).toBe(expected);
  });

  it('has no default schema for MySQL without schemas', () => {
    expect(toSqlHints(meta(), 'mysql')).toEqual({ namespace: {}, defaultSchema: undefined });
  });

  it('nests schema, table and columns with the column type as detail', () => {
    const m = meta({
      name: 'public',
      tables: [
        {
          name: 'orders',
          columns: [
            { name: 'id', type: 'int4' },
            { name: 'total', type: 'numeric(10,2)' },
          ],
        },
        { name: 'v_orders', view: true, columns: [{ name: 'id', type: 'int4' }] },
        { name: 'empty' },
      ],
    });
    const ns = nsOf(m, 'postgres');
    expect(ns.public.self).toEqual({ label: 'public', type: 'namespace' });
    const tables = ns.public.children as Record<string, Node>;
    expect(Object.keys(tables)).toEqual(['orders', 'v_orders', 'empty']);
    expect(tables.orders.self).toEqual({ label: 'orders', type: 'class' });
    expect(tables.v_orders.self).toEqual({ label: 'v_orders', type: 'type' });
    expect(tables.orders.children).toEqual([
      { label: 'id', type: 'property', detail: 'int4' },
      { label: 'total', type: 'property', detail: 'numeric(10,2)' },
    ]);
    expect(tables.empty.children).toEqual([]);
  });

  it('returns the same object for the same metadata, and rebuilds for new metadata', () => {
    const m = meta({ name: 'main', tables: [{ name: 't' }] });
    const first = toSqlHints(m, 'sqlite');
    expect(toSqlHints(m, 'sqlite')).toBe(first);
    expect(toSqlHints(meta({ name: 'main', tables: [{ name: 't' }] }), 'sqlite')).not.toBe(first);
  });

  it('escapes dots in the object keys but keeps the original label', () => {
    const ns = nsOf(meta({ name: 'a.b', tables: [{ name: 'c.d', columns: [{ name: 'e.f', type: 't' }] }] }), 'sqlite');
    expect(Object.keys(ns)).toEqual(['a\\.b']);
    expect(ns['a\\.b'].self.label).toBe('a.b');
    const tables = ns['a\\.b'].children as Record<string, Node>;
    expect(Object.keys(tables)).toEqual(['c\\.d']);
    expect(tables['c\\.d'].self.label).toBe('c.d');
    expect((tables['c\\.d'].children as { label: string }[])[0].label).toBe('e.f');
  });

  describe('apply quotes only names that are not plain identifiers', () => {
    const applyOfTable = (provider: Provider, name: string) => {
      const tables = nsOf(meta({ name: 's', tables: [{ name }] }), provider).s.children as Record<string, Node>;
      return tables[name.replaceAll('.', '\\.')].self.apply;
    };

    it.each([
      ['postgres', 'Order Items', '"Order Items"'],
      ['postgres', 'UserId', '"UserId"'],
      ['postgres', 'orders', undefined],
      ['postgres', 'a"b', '"a""b"'],
      ['postgres', '1abc', '"1abc"'],
      ['sqlite', 'Order Items', '"Order Items"'],
      ['sqlite', 'UserId', undefined],
      ['sqlite', 'a"b', '"a""b"'],
      ['mysql', 'Order Items', '`Order Items`'],
      ['mysql', 'a`b', '`a``b`'],
      ['mysql', 'UserId', undefined],
      ['mariadb', 'order-items', '`order-items`'],
      ['sqlserver', 'Order Items', '[Order Items]'],
      ['sqlserver', 'a]b', '[a]]b]'],
      ['sqlserver', 'UserId', undefined],
      ['mongodb', 'my coll', '"my coll"'],
      ['postgres', 'a.b', '"a.b"'],
    ] as const)('%s table %j -> %j', (provider, name, expected) => {
      expect(applyOfTable(provider, name)).toBe(expected);
    });

    it('quotes schema and column names the same way', () => {
      const ns = nsOf(
        meta({ name: 'My Schema', tables: [{ name: 't', columns: [{ name: 'Col One', type: 'int' }] }] }),
        'sqlserver'
      );
      expect(ns['My Schema'].self.apply).toBe('[My Schema]');
      const tables = ns['My Schema'].children as Record<string, Node>;
      expect((tables.t.children as { apply?: string }[])[0].apply).toBe('[Col One]');
      expect(tables.t.self).not.toHaveProperty('apply');
    });
  });
});
