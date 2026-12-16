import type { FlatTreeLineState, FlattenedTreeNodeData, TreeNodeData } from '@mantine/core';

// Giữ object cũ của mỗi node khi dữ liệu hàng không đổi, để hàng `memo` không render lại khi toggle node khác.
const cache = new WeakMap<TreeNodeData, FlattenedTreeNodeData>();

const sameLines = (a: FlatTreeLineState[], b: FlatTreeLineState[]) =>
  a.length === b.length && a.every((line, i) => line === b[i]);

function flattenTo(
  acc: FlattenedTreeNodeData[],
  nodes: TreeNodeData[],
  expandedState: Record<string, boolean>,
  parent: string | null,
  level: number,
  ancestorIsLast: boolean[]
) {
  nodes.forEach((node, i) => {
    const isLast = i === nodes.length - 1;
    const hasLoadedChildren = Array.isArray(node.children) && node.children.length > 0;
    const hasChildren = hasLoadedChildren || !!node.hasChildren;
    const expanded = expandedState[node.value] || false;
    const linesPath: FlatTreeLineState[] = [];
    for (let l = 2; l <= level; l++)
      linesPath.push(l === level ? (isLast ? 'closing' : 'continuing') : ancestorIsLast[l - 1] ? 'none' : 'continuing');

    const old = cache.get(node);
    let flat: FlattenedTreeNodeData;
    if (
      old &&
      old.level === level &&
      old.parent === parent &&
      old.hasChildren === hasChildren &&
      old.expanded === expanded &&
      sameLines(old.linesPath, linesPath)
    )
      flat = old;
    else {
      flat = { node, level, parent, hasChildren, expanded, linesPath };
      cache.set(node, flat);
    }
    acc.push(flat);
    if (expanded && hasLoadedChildren)
      flattenTo(acc, node.children as TreeNodeData[], expandedState, node.value, level + 1, [
        ...ancestorIsLast,
        isLast,
      ]);
  });
}

/** Giống `flattenTreeData` của Mantine nhưng trả lại đúng object cũ cho hàng không đổi. */
export function flattenTreeCached(nodes: TreeNodeData[], expanded: Record<string, boolean>): FlattenedTreeNodeData[] {
  const result: FlattenedTreeNodeData[] = [];
  flattenTo(result, nodes, expanded, null, 1, []);
  return result;
}
