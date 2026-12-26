/** `all`: mặc định mở; `ids`: các node khác với mặc định. */
export type Expansion = { all: boolean; ids: ReadonlySet<string> };

export const COLLAPSED: Expansion = { all: false, ids: new Set() };
export const EXPANDED: Expansion = { all: true, ids: new Set() };

/** `auto` false: node không tự mở khi `all` (cột Array ở Grid). */
export const isOpen = ({ all, ids }: Expansion, id: string, auto = true) => (all && auto) !== ids.has(id);

export const toggle = ({ all, ids }: Expansion, id: string): Expansion => {
  const next = new Set(ids);
  if (!next.delete(id)) next.add(id);
  return { all, ids: next };
};
