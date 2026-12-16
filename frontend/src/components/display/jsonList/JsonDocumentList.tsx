import { type MantineSize, Text } from '@mantine/core';
import { useVirtualizer } from '@tanstack/react-virtual';
import { memo, useEffect, useMemo, useRef } from 'react';
import type { UiSizeKey } from '@/common/cnst/settingConst';
import { useRemeasureOnScale, useUiScale } from '@/common/hooks/useUiScale';
import { useSettingStore } from '@/common/stores/settingStore';
import gridClasses from '@/components/display/dataGrid/DataGrid.module.css';
import type { GridEdit } from '@/components/display/dataGrid/useGridEdit';
import classes from '@/components/display/jsonList/JsonDocumentList.module.css';
import { formatRelaxed } from '@/components/display/mongoView/mongoValue';
import FieldInput from '@/components/inputs/FieldInput';

// Chiều cao hàng ước lượng ở cỡ giao diện trung bình (px); hàng được đo lại nên chỉ là giá trị đầu.
const ESTIMATED_ROW_PX = 120;
/** Số dòng JSON tối đa của một khung; dài hơn thì cuộn trong khung. */
const MAX_ROWS = 15;
/** Bắt đầu tải khi hàng cuối đang hiển thị còn cách cuối danh sách đã tải khoảng này. */
const END_THRESHOLD = 20;
/** Cỡ chữ JSON theo cỡ giao diện, nhỏ nhất là sm (xs khó đọc với nội dung nhiều dòng). */
const JSON_SIZE: Record<UiSizeKey, MantineSize> = { small: 'sm', medium: 'md', large: 'lg' };

type JsonRowProps = {
  index: number;
  raw: string | null;
  nullText: string;
  /** Trạng thái sửa của document (chỉ hiện, không sửa ở đây) cùng nhãn của nó. */
  state?: 'New' | 'Edited' | 'Deleted';
  stateLabel?: string;
  size: MantineSize;
};

/** Một document: số thứ tự và khung JSON chỉ đọc. Chỉ hàng đang mount mới format. */
const JsonRow = memo(function JsonRow({ index, raw, nullText, state, stateLabel, size }: JsonRowProps) {
  const value = useMemo(() => (raw === null ? nullText : formatRelaxed(raw)), [raw, nullText]);
  return (
    <>
      <Text
        size={size}
        c="dimmed"
        title={stateLabel}
        className={state ? `${classes.gutter} ${gridClasses[`index${state}`]}` : classes.gutter}
      >
        {index + 1}
      </Text>
      <FieldInput
        type="json"
        size={size}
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
  /** Hàng mới/đã sửa/đã xoá của tab Data: chỉ để hiện. */
  edit?: Pick<GridEdit, 'newRows' | 'edited' | 'deleted' | 'labels'>;
};

/** Danh sách document MongoDB: mỗi document một khung JSON thụt lề, virtualize với chiều cao động. */
function JsonDocumentList({
  rows,
  nullText,
  hasMore = false,
  loading = false,
  onEndReached,
  edit,
}: JsonDocumentListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestedAt = useRef(-1);
  const scale = useUiScale();
  const size = useSettingStore(s => JSON_SIZE[s.draft.size]);
  const newRows = edit?.newRows;
  const newCount = newRows?.length ?? 0;

  // React Compiler đang tắt nên quy tắc lint chỉ dành cho compiler này không áp dụng.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: newCount + rows.length,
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
    if (!hasMore || loading || lastIndex - newCount < rows.length - END_THRESHOLD) return;
    if (requestedAt.current === rows.length) return;
    requestedAt.current = rows.length;
    onEndReached?.();
  }, [hasMore, loading, lastIndex, newCount, rows.length, onEndReached]);

  return (
    <div ref={scrollRef} className={classes.root}>
      <div className={classes.canvas} style={{ height: virtualizer.getTotalSize() }}>
        {items.map(item => {
          const loaded = item.index - newCount;
          const isNew = loaded < 0;
          const state = isNew
            ? 'New'
            : edit?.deleted.has(loaded)
              ? 'Deleted'
              : edit?.edited.has(loaded)
                ? 'Edited'
                : undefined;
          const raw = isNew
            ? (newRows?.[item.index][0] ?? '{}')
            : (edit?.edited.get(loaded)?.get(0) ?? rows[loaded]?.[0] ?? null);
          return (
            <div
              key={item.key}
              ref={virtualizer.measureElement}
              data-index={item.index}
              data-state={state?.toLowerCase()}
              className={classes.row}
              style={{ transform: `translateY(${item.start}px)`, opacity: state === 'Deleted' ? 0.5 : undefined }}
            >
              <JsonRow
                index={item.index}
                raw={raw}
                nullText={nullText}
                state={state}
                stateLabel={state ? edit?.labels[`row${state}`] : undefined}
                size={size}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default memo(JsonDocumentList);
