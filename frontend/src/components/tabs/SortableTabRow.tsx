import {
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { restrictToFirstScrollableAncestor, restrictToHorizontalAxis } from '@dnd-kit/modifiers';
import { horizontalListSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { AnimatePresence } from 'motion/react';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import SortableTab from './SortableTab';
import TabDragPreview from './TabDragPreview';
import TabScroller from './TabScroller';

// Giữ overlay trên trục x và trong dải tab đang hiển thị (viewport của TabScroller, không phủ lên nút +).
const OVERLAY_MODIFIERS = [restrictToHorizontalAxis, restrictToFirstScrollableAncestor];

// Một vị trí chỉ trở thành đích thả khi tab đang kéo phủ ít nhất tỷ lệ này theo chiều rộng (0.9 = gần như phủ kín).
const SWAP_COVER_RATIO = 0.9;

type SortableTabRowProps = {
  tabIds: string[];
  activeTab: string;
  closable: boolean;
  /** Phải giữ ổn định tham chiếu (các tab được memo phụ thuộc vào giá trị này). */
  renderLabel: (tabId: string) => ReactNode;
  /** Phần tử hàng chứa các tab, mang class `chrome.row`. */
  renderRow: (tabs: ReactNode) => ReactNode;
  /** Thứ tự tab mới nhất trong store; phải giữ ổn định tham chiếu. */
  getTabIds: () => string[];
  closeTab: (tabId: string) => void;
  moveTab: (activeId: string, overId: string) => void;
};

/** Hàng tab cuộn và kéo sắp xếp được, dùng chung cho trang tab S3/SQL và cửa sổ ERD. */
function SortableTabRow({
  tabIds,
  activeTab,
  closable,
  renderLabel,
  renderRow,
  getTabIds,
  closeTab,
  moveTab,
}: SortableTabRowProps) {
  const { t } = useTranslation('common');

  // Chỉ bật kéo khi có ít nhất hai tab.
  const sortable = tabIds.length > 1;

  // Chỉ dùng con trỏ (cần di chuyển 5px mới bắt đầu kéo, nên click vẫn chọn được tab).
  // Không dùng KeyboardSensor: Space/Enter chọn tab; Ctrl+Shift+Left/Right sắp xếp tab bằng bàn phím (onMoveTab).
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  // Trình đọc màn hình đọc nội dung này cho từng tab thay cho mặc định của dnd-kit (không hỗ trợ kéo bằng bàn phím).
  const accessibility = useMemo(() => ({ screenReaderInstructions: { draggable: t('tab.drag') } }), [t]);

  const [activeId, setActiveId] = useState<string | null>(null);
  const draggingRef = useRef(false);
  const overIdRef = useRef<UniqueIdentifier | null>(null);

  // Chọn vị trí được overlay phủ >= SWAP_COVER_RATIO; nếu không thì giữ vị trí trước đó (tránh nhấp nháy hoặc bỏ sót).
  const collisionDetection = useCallback<CollisionDetection>(
    ({ active, collisionRect, droppableRects, droppableContainers }) => {
      const { left, right } = collisionRect;
      let best: { id: UniqueIdentifier; ratio: number } | null = null;
      for (const { id } of droppableContainers) {
        const rect = droppableRects.get(id);
        if (!rect) continue;
        const ratio = (Math.min(right, rect.right) - Math.max(left, rect.left)) / rect.width;
        if (ratio >= SWAP_COVER_RATIO && (!best || ratio > best.ratio)) best = { id, ratio };
      }
      overIdRef.current = best?.id ?? overIdRef.current ?? active.id;
      return [{ id: overIdRef.current }];
    },
    []
  );

  const onDragStartTab = useCallback(({ active }: DragStartEvent) => {
    draggingRef.current = true;
    overIdRef.current = active.id;
    setActiveId(String(active.id));
  }, []);
  const onDragCancelTab = useCallback(() => {
    draggingRef.current = false;
    overIdRef.current = null;
    setActiveId(null);
  }, []);
  const onDragEndTab = useCallback(
    ({ active, over }: DragEndEvent) => {
      draggingRef.current = false;
      overIdRef.current = null;
      setActiveId(null);
      if (over) moveTab(String(active.id), String(over.id));
    },
    [moveTab]
  );

  // Đổi chỗ tab với tab kế bên. Không làm gì nếu tab đang ở một trong hai đầu.
  const onMoveTab = useCallback(
    (tabId: string, offset: -1 | 1) => {
      const ids = getTabIds();
      const target = ids[ids.indexOf(tabId) + offset];
      if (target) moveTab(tabId, target);
    },
    [getTabIds, moveTab]
  );

  const onClickCloseTab = useCallback(
    (tabId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      closeTab(tabId);
    },
    [closeTab]
  );

  // Cuộn để hiện tab đang hoạt động khi tab thay đổi, được thêm hoặc đóng; không cuộn khi chỉ sắp xếp lại.
  const scrollerRef = useRef<HTMLDivElement>(null);
  const tabCount = tabIds.length;
  useEffect(() => {
    if (draggingRef.current) return;
    scrollerRef.current
      ?.querySelector('[data-active]:not([data-exiting])')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tabCount, activeTab]);

  return (
    <TabScroller ref={scrollerRef}>
      <DndContext
        sensors={sensors}
        accessibility={accessibility}
        collisionDetection={collisionDetection}
        onDragStart={onDragStartTab}
        onDragEnd={onDragEndTab}
        onDragCancel={onDragCancelTab}
      >
        <SortableContext items={tabIds} strategy={horizontalListSortingStrategy}>
          {renderRow(
            <AnimatePresence initial={false}>
              {tabIds.map(key => (
                <SortableTab
                  renderLabel={renderLabel}
                  key={key}
                  tabId={key}
                  closable={closable}
                  sortable={sortable}
                  onClickClose={onClickCloseTab}
                  onMoveTab={onMoveTab}
                />
              ))}
            </AnimatePresence>
          )}
        </SortableContext>
        {createPortal(
          <DragOverlay modifiers={OVERLAY_MODIFIERS} dropAnimation={null}>
            {activeId && <TabDragPreview label={renderLabel(activeId)} closable={closable} />}
          </DragOverlay>,
          document.body
        )}
      </DndContext>
    </TabScroller>
  );
}
export default SortableTabRow;
