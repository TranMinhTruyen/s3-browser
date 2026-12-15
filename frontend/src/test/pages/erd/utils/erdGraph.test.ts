import type { SchemaMetadataOutput } from '@wails/S3Browser/models';
import { describe, expect, it } from 'vitest';
import { buildErdGraph, erdHandleId, toEdges } from '@/pages/erd/utils/erdGraph';

type Fk = { name: string; columns: string[]; refSchema: string; refTable: string; refColumns: string[] };
const col = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  type: 'int',
  notNull: false,
  pk: 0,
  ...extra,
});
const table = (name: string, columns: ReturnType<typeof col>[], foreignKeys?: Fk[], view = false) => ({
  name,
  view,
  columns,
  foreignKeys,
});
const meta = (...tables: ReturnType<typeof table>[]) =>
  ({ schemas: [{ name: 'public', tables }] }) as unknown as SchemaMetadataOutput;

describe('buildErdGraph', () => {
  const full = meta(
    table('users', [col('id', { pk: 1, notNull: true }), col('name', { type: 'text' })]),
    table(
      'orders',
      [col('id', { pk: 1 }), col('user_id'), col('tenant'), col('parent_id')],
      [
        {
          name: 'fk_user',
          columns: ['user_id', 'tenant'],
          refSchema: 'public',
          refTable: 'users',
          refColumns: ['id', 'tenant'],
        },
        { name: 'fk_self', columns: ['parent_id'], refSchema: 'public', refTable: 'orders', refColumns: ['id'] },
        { name: 'fk_ext', columns: ['tenant'], refSchema: 'audit', refTable: 'log', refColumns: ['tenant'] },
        { name: 'fk_ext2', columns: ['tenant'], refSchema: 'audit', refTable: 'log', refColumns: ['tenant', 'id'] },
      ]
    ),
    table('v_users', [col('id')], undefined, true)
  );

  it('keeps only tables, adds one ghost for foreign keys leaving the schema, and builds every foreign key', () => {
    const { tables, fks } = buildErdGraph(full, 'public');

    expect(tables.map(t => [t.table, t.ghost])).toEqual([
      ['users', false],
      ['orders', false],
      ['log', true],
    ]);
    expect(fks).toHaveLength(4);
    expect(toEdges(fks)).toHaveLength(5);
  });

  it('flags primary key, not null and foreign key columns', () => {
    const { tables } = buildErdGraph(full, 'public');

    expect(tables[0].columns).toEqual([
      { name: 'id', type: 'int', notNull: true, pk: true, fk: false },
      { name: 'name', type: 'text', notNull: false, pk: false, fk: false },
    ]);
    expect(tables[1].columns.map(c => [c.name, c.fk])).toEqual([
      ['id', false],
      ['user_id', true],
      ['tenant', true],
      ['parent_id', true],
    ]);
  });

  it('numbers the foreign keys of a table and encodes ids so dotted names do not collide', () => {
    const { tables, fks } = buildErdGraph(full, 'public');

    expect(fks.map(f => f.id)).toEqual(['public/orders#0', 'public/orders#1', 'public/orders#2', 'public/orders#3']);
    expect(fks[0]).toMatchObject({
      name: 'fk_user',
      sourceId: 'public/orders',
      targetId: 'public/users',
      columns: ['user_id', 'tenant'],
      refColumns: ['id', 'tenant'],
    });
    expect(fks[1].targetId).toBe('public/orders');
    expect(tables.find(t => t.ghost)?.id).toBe('audit/log');
  });

  it('gives the ghost table the referenced columns once, without duplicates', () => {
    const ghost = buildErdGraph(full, 'public').tables.find(t => t.ghost);

    expect(ghost?.columns.map(c => c.name)).toEqual(['tenant', 'id']);
    expect(ghost?.columns[0]).toEqual({ name: 'tenant', type: '', notNull: false, pk: false, fk: false });
  });

  it('does not add columns to a real table that is referenced', () => {
    const { tables } = buildErdGraph(full, 'public');

    expect(tables[0].columns.map(c => c.name)).toEqual(['id', 'name']);
  });

  it('does not collide ids of names containing dots or slashes', () => {
    const odd = meta(table('a.b', [col('x')]), table('a/b', [col('x')]));
    const { tables } = buildErdGraph(odd, 'public');

    expect(tables.map(t => t.id)).toEqual(['public/a.b', 'public/a%2Fb']);
  });

  it.each([
    ['unknown schema', 'nope', meta(table('t', [col('a')]))],
    ['no schemas', 'public', {} as SchemaMetadataOutput],
  ])('returns nothing for %s', (_, schema, input) => {
    expect(buildErdGraph(input, schema)).toEqual({ tables: [], fks: [] });
  });

  it('handles tables without foreign keys', () => {
    const { tables, fks } = buildErdGraph(meta(table('t', [col('a')])), 'public');

    expect(tables).toHaveLength(1);
    expect(fks).toEqual([]);
  });

  it('meets the F13 criterion: 3 tables + 1 view + 2-column fk + self fk + fk to another schema = 3 tables, 1 ghost, 4 edges', () => {
    const input = meta(
      table('a', [col('id', { pk: 1 })]),
      table(
        'b',
        [col('x'), col('y'), col('self')],
        [
          { name: 'f1', columns: ['x', 'y'], refSchema: 'public', refTable: 'a', refColumns: ['id', 'id'] },
          { name: 'f2', columns: ['self'], refSchema: 'public', refTable: 'b', refColumns: ['x'] },
          { name: 'f3', columns: ['x'], refSchema: 'other', refTable: 'c', refColumns: ['id'] },
        ]
      ),
      table('c', [col('id')]),
      table('vw', [col('id')], undefined, true)
    );
    const { tables, fks } = buildErdGraph(input, 'public');

    expect(tables.filter(t => !t.ghost)).toHaveLength(3);
    expect(tables.filter(t => t.ghost)).toHaveLength(1);
    expect(toEdges(fks)).toHaveLength(4);
  });
});

describe('toEdges', () => {
  const fk = {
    id: 's#0',
    name: 'fk_name',
    sourceId: 's',
    columns: ['a', 'b'],
    targetId: 't',
    refSchema: 'public',
    refTable: 't',
    refColumns: ['x', 'y'],
  };

  it('creates an edge per column pair with handles, marker and the label only on the first pair', () => {
    const edges = toEdges([fk]);

    expect(edges).toHaveLength(2);
    expect(edges[0]).toMatchObject({
      id: 's#0:0',
      source: 's',
      target: 't',
      sourceHandle: 'a:s',
      targetHandle: 'x:t',
      type: 'smoothstep',
      label: 'fk_name',
      data: { fkId: 's#0' },
    });
    expect(edges[0].markerEnd).toMatchObject({ type: 'arrowclosed' });
    expect(edges[1]).toMatchObject({ id: 's#0:1', sourceHandle: 'b:s', targetHandle: 'y:t' });
    expect(edges[1]).not.toHaveProperty('label');
  });

  it('returns no edge for a foreign key without referenced columns (SQLite pointing at a missing table)', () => {
    expect(toEdges([{ ...fk, columns: ['a'], refColumns: [] }])).toEqual([]);
  });

  it('drops only the column pairs that have no referenced column', () => {
    const edges = toEdges([{ ...fk, refColumns: ['x'] }]);

    expect(edges).toHaveLength(1);
    expect(edges[0]).toMatchObject({ id: 's#0:0', sourceHandle: 'a:s', targetHandle: 'x:t', label: 'fk_name' });
  });

  it('returns no edge for no foreign key', () => {
    expect(toEdges([])).toEqual([]);
  });

  it('builds handle ids per kind', () => {
    expect(erdHandleId('c', 's')).toBe('c:s');
    expect(erdHandleId('c', 't')).toBe('c:t');
  });
});
