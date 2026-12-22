import { useState } from 'react';

type Options = {
  count: number;
  getItemKey?: (index: number) => unknown;
  estimateSize: (index: number) => number;
};

/** jsdom không có layout: virtualizer giả hiển thị mọi mục. */
export function useAllItemsVirtualizer(options: Options) {
  const items: { key: unknown; index: number; size: number; start: number; end: number }[] = [];
  let total = 0;
  for (let index = 0; index < options.count; index++) {
    const size = options.estimateSize(index);
    items.push({ key: options.getItemKey?.(index) ?? index, index, size, start: total, end: total + size });
    total += size;
  }
  // Một instance ổn định qua các lần render, như virtualizer thật.
  const [instance] = useState(() => ({
    items,
    total,
    measure: () => {},
    scrollToIndex: () => {},
    getVirtualItems() {
      return this.items;
    },
    getTotalSize() {
      return this.total;
    },
  }));
  return Object.assign(instance, { items, total });
}
