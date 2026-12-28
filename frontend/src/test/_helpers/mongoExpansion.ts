/**
 * Trạng thái mở/đóng cho `MongoTree`/`MongoGrid` trong test: đúng hình `Expansion` (`all`, `ids`),
 * kèm `has` cho chữ ký cũ nhận `Set`.
 */
export const expansionOf = (ids: Iterable<string> = [], all = false) => {
  const set = new Set(ids);
  return { all, ids: set as ReadonlySet<string>, has: (id: string) => set.has(id) };
};
