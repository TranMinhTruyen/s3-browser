import { Text } from '@mantine/core';
import { useVirtualizer } from '@tanstack/react-virtual';
import { memo, useEffect, useMemo, useRef } from 'react';
import { useRemeasureOnScale, useUiScale } from '@/common/hooks/useUiScale';
import classes from '@/components/display/jsonList/JsonDocumentList.module.css';
import FieldInput from '@/components/inputs/FieldInput';

// Chiều cao hàng ước lượng ở cỡ giao diện trung bình (px); hàng được đo lại nên chỉ là giá trị đầu.
const ESTIMATED_ROW_PX = 120;
/** Số dòng JSON tối đa của một khung; dài hơn thì cuộn trong khung. */
const MAX_ROWS = 15;
/** Bắt đầu tải khi hàng cuối đang hiển thị còn cách cuối danh sách đã tải khoảng này. */
const END_THRESHOLD = 20;

/** JSON thụt lề 2 khoảng trắng; giá trị không phải JSON hợp lệ giữ nguyên chuỗi gốc. */
const formatJson = (raw: string): string => {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
};

type JsonRowProps = {
  index: number;
  raw: string | null;
  nullText: string;
};

/** Một document: số thứ tự và khung JSON chỉ đọc. Chỉ hàng đang mount mới format. */
const JsonRow = memo(function JsonRow({ index, raw, nullText }: JsonRowProps) {
  const value = useMemo(() => (raw === null ? nullText : formatJson(raw)), [raw, nullText]);
  return (
    <>
      <Text size="xs" c="dimmed" className={classes.gutter}>
        {index + 1}
      </Text>
      <FieldInput
        type="json"
        size="xs"
        className={classes.json}
        readOnly
        autosize
        minRows={1}
        maxRows={MAX_ROWS}
        value={value}
      />
    </>
  );
});

type JsonDocumentListProps = {
  /** Mỗi hàng là một document ở cột đầu tiên. */
  rows: (string | null)[][];
  /** Nội dung hiển thị cho ô NULL (đã được dịch). */
  nullText: string;
  /** Có thể tải thêm hàng bằng `onEndReached`. */
  hasMore?: boolean;
  /** Đang tải một trang: không gọi `onEndReached`. */
  loading?: boolean;
  /** Được gọi một lần cho mỗi `rows.length` khi sắp đến cuối; hàm phải ổn định. */
  onEndReached?: () => void;
};

/** Danh sách document MongoDB: mỗi document một khung JSON thụt lề, virtualize với chiều cao động. */
function JsonDocumentList({ rows, nullText, hasMore = false, loading = false, onEndReached }: JsonDocumentListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestedAt = useRef(-1);
  const scale = useUiScale();

  // React Compiler đang tắt nên quy tắc lint chỉ dành cho compiler này không áp dụng.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => Math.round(ESTIMATED_ROW_PX * scale),
    getItemKey: index => index,
    overscan: 4,
  });
  useRemeasureOnScale(virtualizer, scale);

  const items = virtualizer.getVirtualItems();
  const lastIndex = items.length > 0 ? items[items.length - 1].index : -1;

  // Trang tải về có thể ít hàng hơn page size nên chỉ xác định "sắp đến cuối" dựa trên những hàng đã tải.
  useEffect(() => {
    if (!hasMore || loading || lastIndex < rows.length - END_THRESHOLD) return;
    if (requestedAt.current === rows.length) return;
    requestedAt.current = rows.length;
    onEndReached?.();
  }, [hasMore, loading, lastIndex, rows.length, onEndReached]);

  return (
    <div ref={scrollRef} className={classes.root}>
      <div className={classes.canvas} style={{ height: virtualizer.getTotalSize() }}>
        {items.map(item => (
          <div
            key={item.key}
            ref={virtualizer.measureElement}
            data-index={item.index}
            className={classes.row}
            style={{ transform: `translateY(${item.start}px)` }}
          >
            <JsonRow index={item.index} raw={rows[item.index]?.[0] ?? null} nullText={nullText} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default memo(JsonDocumentList);
