import { defaultRangeExtractor, type Range } from '@tanstack/react-virtual';

/** Chỉ số trong phạm vi virtualizer cùng chỉ số được ghim (ô/node đang sửa), bỏ qua chỉ số vượt quá `count`. */
export const withPinned = (range: Range, pin: number | undefined) => {
  const indexes = defaultRangeExtractor(range);
  return pin === undefined || pin < 0 || pin >= range.count || indexes.includes(pin)
    ? indexes
    : [...indexes, pin].sort((a, b) => a - b);
};
