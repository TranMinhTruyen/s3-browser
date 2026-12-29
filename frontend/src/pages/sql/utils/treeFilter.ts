import type { FlattenedTreeNodeData } from '@mantine/core';
import type { NodeMeta } from '@/pages/sql/utils/dbObjectSource';

/** Hàng của cây sau khi lọc: node, ô lọc của một nhóm, hoặc dòng "không khớp". `level` là cấp của các node con. */
export type TreeRow =
  { type: 'node'; flat: FlattenedTreeNodeData } | { type: 'filter' | 'noMatch'; group: string; level: number };

const metaOf = (flat: FlattenedTreeNodeData) => flat.node.nodeProps as NodeMeta;

const isFilterable = (flat: FlattenedTreeNodeData) => {
  const { kind, group } = metaOf(flat);
  return kind === 'group' && (group === 'tables' || group === 'collections');
};

/**
 * Chèn ô lọc sau mỗi nhóm Tables/Collections đang mở có node con và chỉ giữ các con có tên chứa chuỗi lọc của nhóm
 * (không phân biệt hoa thường). `filters` lập chỉ mục theo giá trị node nhóm.
 */
export function applyTreeFilters(nodes: FlattenedTreeNodeData[], filters: Record<string, string>): TreeRow[] {
  const rows: TreeRow[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const flat = nodes[i];
    rows.push({ type: 'node', flat });
    const level = flat.level + 1;
    if (!isFilterable(flat) || nodes[i + 1]?.level !== level) continue;

    const group = flat.node.value;
    const text = (filters[group] ?? '').toLocaleLowerCase();
    rows.push({ type: 'filter', group, level });
    let matched = false;
    while (nodes[i + 1]?.level === level) {
      const child = nodes[++i];
      if (!metaOf(child).name.toLocaleLowerCase().includes(text)) continue;
      rows.push({ type: 'node', flat: child });
      matched = true;
    }
    if (!matched) rows.push({ type: 'noMatch', group, level });
  }
  return rows;
}
