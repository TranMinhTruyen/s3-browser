import type { FlattenedTreeNodeData } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import { buildTreeNodes, type DbSchema, type NodeMeta } from '@/pages/sql/utils/dbObjectSource';
import { flattenTreeCached } from '@/pages/sql/utils/flattenTree';
import { applyTreeFilters } from '@/pages/sql/utils/treeFilter';

const SEP = '\u001f';
const path = (...parts: string[]) => parts.join(SEP);
const group = (database: string, name: string) => path('p', database, 'public', name);

const schema = (tables: string[], views: string[] = []): DbSchema => ({
  name: 'public',
  tables,
  views,
  indexes: [],
  triggers: [],
});

/** Danh sách phẳng của một hoặc nhiều database đã mở; `open` là các nhóm đang mở rộng. */
function flatten(databases: Record<string, DbSchema>, open: string[], provider: 'postgres' | 'mongodb' = 'postgres') {
  const nodes = Object.entries(databases).flatMap(([database, s]) =>
    buildTreeNodes('p', database, [s], provider === 'mongodb', provider)
  );
  const expanded: Record<string, boolean> = {};
  for (const database of Object.keys(databases)) {
    expanded[path('p', database)] = true;
    expanded[path('p', database, 'public')] = true;
  }
  for (const value of open) expanded[value] = true;
  return flattenTreeCached(nodes, expanded);
}

/*
 * Plan không chốt hình dạng phần tử trả về, chỉ chốt ba loại `node`, `filter`, `noMatch`: đọc loại từ một thuộc tính bất kỳ.
 * `node` phải giữ nguyên tham chiếu của node đã làm phẳng.
 */
function describeItems(items: readonly object[], input: FlattenedTreeNodeData[]) {
  return items.map(item => {
    const values = Object.values(item);
    const kinds = ['node', 'filter', 'noMatch'].filter(kind => values.includes(kind));
    expect(kinds).toHaveLength(1);
    const [kind] = kinds;
    if (kind !== 'node') return `<${kind}>`;
    const flat = input.find(f => f === (item as unknown) || values.includes(f) || values.includes(f.node));
    expect(flat).toBeDefined();
    return (flat!.node.nodeProps as NodeMeta).name;
  });
}

const run = (input: FlattenedTreeNodeData[], filters: Record<string, string>) =>
  describeItems(applyTreeFilters(input, filters), input);

const TABLES = ['orders', 'Order_Items', 'users'];

describe('F1 step 2: applyTreeFilters', () => {
  it('adds a filter row right after an expanded Tables group with children', () => {
    const input = flatten({ app: schema(TABLES, ['v_orders']) }, [group('app', 'tables'), group('app', 'views')]);

    expect(run(input, {})).toEqual([
      'app',
      'public',
      'tables',
      '<filter>',
      'orders',
      'Order_Items',
      'users',
      'views',
      'v_orders',
      'indexes',
      'triggers',
    ]);
  });

  it.each([
    ['ORD', ['orders', 'Order_Items']],
    ['ord', ['orders', 'Order_Items']],
    ['_it', ['Order_Items']],
    ['sers', ['users']],
  ])('keeps the children whose name contains %s, ignoring case', (text, kept) => {
    const input = flatten({ app: schema(TABLES) }, [group('app', 'tables')]);

    expect(run(input, { [group('app', 'tables')]: text })).toEqual([
      'app',
      'public',
      'tables',
      '<filter>',
      ...kept,
      'views',
      'indexes',
      'triggers',
    ]);
  });

  it('keeps the filter row and adds a noMatch row when nothing matches', () => {
    const input = flatten({ app: schema(TABLES) }, [group('app', 'tables')]);

    expect(run(input, { [group('app', 'tables')]: 'zzz' })).toEqual([
      'app',
      'public',
      'tables',
      '<filter>',
      '<noMatch>',
      'views',
      'indexes',
      'triggers',
    ]);
  });

  it('adds no filter row to a collapsed group, an empty group or the Views group', () => {
    const collapsed = flatten({ app: schema(TABLES) }, []);
    const empty = flatten({ app: schema([], ['v_orders']) }, [group('app', 'tables'), group('app', 'views')]);

    expect(run(collapsed, { [group('app', 'tables')]: 'ord' })).toEqual([
      'app',
      'public',
      'tables',
      'views',
      'indexes',
      'triggers',
    ]);
    expect(run(empty, { [group('app', 'views')]: 'zzz' })).toEqual([
      'app',
      'public',
      'tables',
      'views',
      'v_orders',
      'indexes',
      'triggers',
    ]);
  });

  it('filters the MongoDB Collections group', () => {
    const input = flatten({ app: schema(['logs', 'users']) }, [group('app', 'collections')], 'mongodb');

    expect(run(input, { [group('app', 'collections')]: 'LOG' })).toEqual([
      'app',
      'collections',
      '<filter>',
      'logs',
      'views',
    ]);
  });

  it('keeps the text of each database to its own group', () => {
    const input = flatten({ app: schema(TABLES), shop: schema(TABLES) }, [
      group('app', 'tables'),
      group('shop', 'tables'),
    ]);

    expect(run(input, { [group('app', 'tables')]: 'users' })).toEqual([
      'app',
      'public',
      'tables',
      '<filter>',
      'users',
      'views',
      'indexes',
      'triggers',
      'shop',
      'public',
      'tables',
      '<filter>',
      ...TABLES,
      'views',
      'indexes',
      'triggers',
    ]);
  });

  it('PERF-F1-01 filters 10,000 tables without copying the kept nodes or changing the input', () => {
    const names = Array.from({ length: 10_000 }, (_, i) => `table_${i}`);
    const input = flatten({ app: schema(names) }, [group('app', 'tables')]);
    const snapshot = [...input];

    const items = applyTreeFilters(input, { [group('app', 'tables')]: 'table_9999' });

    expect(describeItems(items, input)).toEqual([
      'app',
      'public',
      'tables',
      '<filter>',
      'table_9999',
      'views',
      'indexes',
      'triggers',
    ]);
    expect(input).toEqual(snapshot);
  });
});
