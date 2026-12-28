import {
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  type DragStartEvent,
  getClientRect,
  type Modifier,
  PointerSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { restrictToHorizontalAxis } from '@dnd-kit/modifiers';
import { horizontalListSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { AnimatePresence, useReducedMotion } from 'motion/react';
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import SortableTab from './SortableTab';
import TabDragPreview from './TabDragPreview';
import TabScroller from './TabScroller';

// Một chỗ chỉ nhận tab đang kéo khi bị phủ ít nhất tỷ lệ này theo chiều rộng.
const SWAP_COVER_RATIO = 0.5;
// Quay về phía xuất phát, chỗ mới phải được phủ hơn chỗ đang giữ từng này (tay rung quanh ngưỡng không đổi qua lại).
const RETURN_MARGIN = 0.2;
// Sai số khi so sánh hai tỷ lệ.
const EPSILON = 1e-6;

const DROP_ANIMATION = { duration: 150, easing: 'ease-out' };

// Lớp trong suốt nhận chuột thay cho tab và nút + khi đang kéo (không tooltip nào mở); dưới DragOverlay (z-index 999).
const DRAG_SHIELD_STYLE: CSSProperties = { position: 'fixed', inset: 0, zIndex: 998, cursor: 'grabbing' };
// Ảnh kéo chỉ để nhìn: lúc nó còn bay về, lăn ngang và nhấn chuột phải tới được tab bên dưới (ảnh nằm ngoài dải).
const DRAG_PICTURE_STYLE: CSSProperties = { pointerEvents: 'none' };

/** Đo đúng hộp của tab thay vì khung bọc (còn chứa chân cong), để ảnh kéo nằm và trượt về khớp tab. */
function measureTab(node: HTMLElement) {
  const rect = getClientRect(node, { ignoreTransform: true });
  const tab = node.querySelector('[role="tab"]');
  if (!tab) return rect;
  const outer = node.getBoundingClientRect();
  const inner = tab.getBoundingClientRect();
  const left = rect.left + inner.left - outer.left;
  const top = rect.top + inner.top - outer.top;
  const { width, height } = inner;
  return { left, top, width, height, right: left + width, bottom: top + height };
}

const MEASURING = { draggable: { measure: measureTab } };

/** Chỗ tab đang kéo sẽ vào: chỗ bị phủ nhiều nhất nếu đạt ngưỡng, nếu không thì giữ `current`. */
function pickSlot(
  { active, collisionRect, droppableRects, droppableContainers }: Parameters<CollisionDetection>[0],
  current: UniqueIdentifier
) {
  const { left, right } = collisionRect;
  const getRatio = (id: UniqueIdentifier) => {
    const rect = droppableRects.get(id);
    return rect ? Math.max(0, Math.min(right, rect.right) - Math.max(left, rect.left)) / rect.width : 0;
  };
  let best = current;
  let bestRatio = getRatio(current);
  for (const { id } of droppableContainers) {
    if (id === current) continue;
    const ratio = getRatio(id);
    // Bằng nhau thì chỗ khác `current` thắng: phủ đúng một nửa là đổi chỗ, ở cả hai chiều.
    if (ratio > bestRatio + EPSILON || (best === current && ratio >= bestRatio - EPSILON)) {
      best = id;
      bestRatio = ratio;
    }
  }
  if (bestRatio < SWAP_COVER_RATIO - EPSILON) return current;

  const start = droppableRects.get(active.id);
  if (!start) return best;
  const getDistance = (id: UniqueIdentifier) => Math.abs((droppableRects.get(id)?.left ?? start.left) - start.left);
  if (getDistance(best) > getDistance(current)) return best;
  return bestRatio - getRatio(current) >= RETURN_MARGIN - EPSILON ? best : current;
}

/**
 * Giữ tab đang kéo giữa tab đầu và tab cuối của khung cuộn, và đánh dấu trên khung bọc ảnh kéo khi nó chạm đầu trái
 * của dải. Chỉ dùng ref và DOM để không render lại khi di chuyển.
 */
function useStripEnds(scrollerRef: RefObject<HTMLDivElement | null>, getTabIds: () => string[]) {
  const limitRef = useRef({ left: 0, right: 0, foot: 0 });
  const overlayRef = useRef<HTMLDivElement>(null);

  const markStart = useCallback((atStart: boolean) => {
    overlayRef.current?.toggleAttribute('data-at-start', atStart);
  }, []);

  // Trên khung cuộn, chỉ trong lúc giữ tab: góc khung nội dung vuông theo (chromeTab.module.css).
  const markHeld = useCallback(
    (atStart: boolean) => {
      scrollerRef.current?.toggleAttribute('data-held-at-start', atStart);
    },
    [scrollerRef]
  );

  /** Đánh dấu theo vị trí của `tabId` trong dải. */
  const markPlace = useCallback((tabId: string) => markStart(getTabIds()[0] === tabId), [getTabIds, markStart]);

  const startAt = useCallback(
    (tabId: string) => {
      const scroller = scrollerRef.current as HTMLDivElement;
      const frame = scroller.getBoundingClientRect();
      // Đệm hàng tab (chỗ cho chân cong): tab đầu, cuối cách mép khung đúng từng này.
      const foot = Number.parseFloat(getComputedStyle(scroller.firstElementChild as Element).paddingLeft) || 0;
      limitRef.current = { left: frame.left + foot, right: frame.right - foot, foot };
      markPlace(tabId);
    },
    [scrollerRef, markPlace]
  );

  // Đặt ở DndContext (không phải DragOverlay) để đích thả tính theo đúng vị trí đang thấy.
  const clampToStrip = useCallback<Modifier>(({ transform, draggingNodeRect }) => {
    const { left, right } = limitRef.current;
    if (!draggingNodeRect || right - left < draggingNodeRect.width) return transform;
    const x = Math.min(Math.max(transform.x, left - draggingNodeRect.left), right - draggingNodeRect.right);
    return { ...transform, x };
  }, []);
  const modifiers = useMemo(() => [restrictToHorizontalAxis, clampToStrip], [clampToStrip]);

  const onDragMove = useCallback(
    ({ active }: DragMoveEvent) => {
      const rect = active.rect.current.translated;
      if (!rect) return;
      const { left, foot } = limitRef.current;
      const atStart = rect.left - left < foot;
      markStart(atStart);
      markHeld(atStart);
    },
    [markStart, markHeld]
  );

  return { overlayRef, modifiers, startAt, markPlace, markHeld, onDragMove };
}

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
  /** Chọn tab vừa bắt đầu được kéo. */
  onChangeTab: (tabId: string) => void;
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
  onChangeTab,
  closeTab,
  moveTab,
}: SortableTabRowProps) {
  const { t } = useTranslation('common');
  const reducedMotion = useReducedMotion();

  // Chỉ bật kéo khi có ít nhất hai tab.
  const sortable = tabIds.length > 1;

  // Chỉ dùng con trỏ (cần di chuyển 5px mới bắt đầu kéo, nên click vẫn chọn được tab).
  // Không dùng KeyboardSensor: Space/Enter chọn tab; Ctrl+Shift+Left/Right sắp xếp tab bằng bàn phím (onMoveTab).
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  // Trình đọc màn hình đọc nội dung này cho từng tab thay cho mặc định của dnd-kit (không hỗ trợ kéo bằng bàn phím).
  const accessibility = useMemo(() => ({ screenReaderInstructions: { draggable: t('tab.drag') } }), [t]);

  const [activeId, setActiveId] = useState<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const overIdRef = useRef<UniqueIdentifier | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const { overlayRef, modifiers, startAt, markPlace, markHeld, onDragMove } = useStripEnds(scrollerRef, getTabIds);

  const collisionDetection = useCallback<CollisionDetection>(args => {
    overIdRef.current = pickSlot(args, overIdRef.current ?? args.active.id);
    return [{ id: overIdRef.current }];
  }, []);

  const onDragStartTab = useCallback(
    ({ active }: DragStartEvent) => {
      const id = String(active.id);
      draggingIdRef.current = id;
      overIdRef.current = active.id;
      setActiveId(id);
      startAt(id);
      // Tab đang đóng còn trên màn hình nhưng đã rời store: chọn nó làm nơi gọi render lặp vô hạn.
      if (id !== activeTab && getTabIds().includes(id)) onChangeTab(id);
    },
    [activeTab, getTabIds, onChangeTab, startAt]
  );
  const onDragCancelTab = useCallback(() => {
    markPlace(draggingIdRef.current ?? '');
    markHeld(false);
    draggingIdRef.current = null;
    overIdRef.current = null;
    setActiveId(null);
  }, [markPlace, markHeld]);
  const onDragEndTab = useCallback(
    ({ active, over }: DragEndEvent) => {
      // Trước `moveTab`: `over` đang giữ đúng vị trí tab sẽ tới.
      markPlace(String(over?.id ?? active.id));
      markHeld(false);
      draggingIdRef.current = null;
      overIdRef.current = null;
      setActiveId(null);
      if (over) moveTab(String(active.id), String(over.id));
    },
    [markPlace, markHeld, moveTab]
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
  const tabCount = tabIds.length;
  useEffect(() => {
    if (draggingIdRef.current !== null) return;
    scrollerRef.current
      ?.querySelector('[data-active]:not([data-exiting])')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tabCount, activeTab]);

  return (
    <TabScroller ref={scrollerRef} draggingRef={draggingIdRef} isDragging={activeId !== null}>
      <DndContext
        sensors={sensors}
        accessibility={accessibility}
        collisionDetection={collisionDetection}
        modifiers={modifiers}
        measuring={MEASURING}
        onDragStart={onDragStartTab}
        onDragMove={onDragMove}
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
          <>
            {activeId !== null && <div data-tab-drag-shield style={DRAG_SHIELD_STYLE} />}
            <div ref={overlayRef} data-tab-drag-picture style={DRAG_PICTURE_STYLE}>
              <DragOverlay dropAnimation={reducedMotion ? null : DROP_ANIMATION}>
                {activeId && <TabDragPreview label={renderLabel(activeId)} closable={closable} />}
              </DragOverlay>
            </div>
          </>,
          document.body
        )}
      </DndContext>
    </TabScroller>
  );
}
export default SortableTabRow;
