import { flattenTreeData, type TreeNodeData } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import { flattenTreeCached } from '@/pages/sql/utils/flattenTree';

const leaf = (value: string): TreeNodeData => ({ value, label: value });
const makeTree = (): TreeNodeData[] => [
  {
    value: 'a',
    label: 'a',
    children: [leaf('a1'), { value: 'a2', label: 'a2', children: [leaf('a2x'), leaf('a2y')] }],
  },
  { value: 'b', label: 'b', hasChildren: true },
  { value: 'c', label: 'c', children: [] },
  { value: 'd', label: 'd', children: [leaf('d1')] },
];
const strip = (flat: ReturnType<typeof flattenTreeCached>) =>
  flat.map(({ node, level, parent, hasChildren, expanded }) => ({
    value: node.value,
    level,
    parent,
    hasChildren,
    expanded,
  }));

describe('flattenTreeCached', () => {
  it.each([
    ['all collapsed', {}],
    ['top expanded', { a: true, d: true }],
    ['nested expanded', { a: true, a2: true }],
    ['expanded node without loaded children', { b: true, c: true }],
  ])('matches Mantine flattenTreeData: %s', (_name, expanded) => {
    const nodes = makeTree();
    const mine = flattenTreeCached(nodes, expanded);
    const theirs = flattenTreeData(nodes, expanded);
    expect(strip(mine)).toEqual(strip(theirs));
    expect(mine.map(f => f.linesPath)).toEqual(theirs.map(f => f.linesPath));
  });

  it('returns an empty list for no node', () => {
    expect(flattenTreeCached([], {})).toEqual([]);
  });

  it('keeps the object of every row that did not change when another node is toggled', () => {
    const nodes = makeTree();
    const before = flattenTreeCached(nodes, { a: true });
    const after = flattenTreeCached(nodes, { a: true, d: true });

    const byValue = (list: typeof before, v: string) => list.find(f => f.node.value === v);
    for (const v of ['a', 'a1', 'a2', 'b', 'c']) expect(byValue(after, v)).toBe(byValue(before, v));
    expect(byValue(after, 'd')).not.toBe(byValue(before, 'd'));
    expect(byValue(after, 'd')?.expanded).toBe(true);
    expect(byValue(after, 'd1')).toBeDefined();
  });

  it('returns the same objects when called again with the same input', () => {
    const nodes = makeTree();
    const first = flattenTreeCached(nodes, { a: true });
    const second = flattenTreeCached(nodes, { a: true });
    first.forEach((f, i) => expect(second[i]).toBe(f));
  });

  it('builds a new object when the level, parent or line path of a node changes', () => {
    const shared = leaf('s');
    const top = flattenTreeCached([shared], {})[0];
    const nested = flattenTreeCached([{ value: 'p', label: 'p', children: [shared] }], { p: true }).find(
      f => f.node === shared
    );
    expect(nested).not.toBe(top);
    expect(nested?.level).toBe(2);
    expect(nested?.parent).toBe('p');

    // Cùng level + parent nhưng khác vị trí cuối cùng nên khác `linesPath`.
    const other = leaf('o');
    const parent = (children: TreeNodeData[]): TreeNodeData[] => [{ value: 'p2', label: 'p2', children }];
    const last = flattenTreeCached(parent([other, shared]), { p2: true }).find(f => f.node === shared);
    const notLast = flattenTreeCached(parent([shared, other]), { p2: true }).find(f => f.node === shared);
    expect(last?.linesPath).not.toEqual(notLast?.linesPath);
    expect(notLast).not.toBe(last);
  });

  it('builds a new object when hasChildren changes for the same node', () => {
    const node: TreeNodeData = { value: 'h', label: 'h' };
    const first = flattenTreeCached([node], {})[0];
    node.children = [leaf('h1')];
    const second = flattenTreeCached([node], {})[0];
    expect(second).not.toBe(first);
    expect(second.hasChildren).toBe(true);
  });
});
