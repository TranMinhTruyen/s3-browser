import { ChevronLeft, ChevronRight } from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import {
  type ReactNode,
  type Ref,
  type RefObject,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { fadeScale, TRANSITION_FAST } from '@/common/cnst/motionConst';
import ActionIcon from '@/components/buttons/ActionIcon';
import chrome from './chromeTab.module.css';

type TabScrollerProps = {
  /** Trỏ đến vùng cuộn (dùng cho scrollIntoView / phần tử cuộn cha của dnd-kit). */
  ref?: Ref<HTMLDivElement | null>;
  /** Khác null khi đang kéo tab: không tự chỉnh vị trí dải dưới con trỏ. */
  draggingRef?: RefObject<string | null>;
  /** Cùng trạng thái ở dạng giá trị: chuyển về false (thả, Escape) thì đo lại. */
  isDragging?: boolean;
  children: ReactNode;
};

// `atEnd` khoá mũi tên phải, `more` là còn nội dung khuất bên phải: `keepFoot` làm cả hai cùng đúng được.
type ScrollState = { overflow: boolean; atStart: boolean; atEnd: boolean; more: boolean };

// Sai số nhỏ hơn một pixel khi so sánh vị trí cuộn.
const EPS = 1;
// Con lăn: quãng đường còn lại giảm theo hệ số 1/e sau mỗi TAU (ms), không phụ thuộc tốc độ khung hình.
const TAU = 90;
// Bấm mũi tên: thời lượng cố định (ms) nên không có đuôi chậm dần.
const CLICK_DURATION = 300;
// Dừng chuyển động (và khớp về đích) khi khoảng cách nhỏ hơn số px này.
const STOP_DISTANCE = 0.5;
// Chờ (ms) sau sự kiện scroll cuối rồi mới chỉnh vị trí dừng, để không giữ tay người đang cuộn.
const SETTLE_DELAY = 150;
// Chờ (ms) sau khi kết thúc kéo rồi mới cuộn tới tab đang chọn: Escape làm ô tab trượt về trong 200ms (transition
// của dnd-kit, có thể bắt đầu trễ vài khung hình), đo lúc còn trượt thì cuộn lệch.
const DRAG_END_DELAY = 300;
// Chờ thêm (ms) rồi đưa tab về lần nữa: máy chậm thì phần cuộn dư của autoscroll có thể tới sau lượt đầu.
const LATE_SCROLL_DELAY = 700;
// Tab đang chọn, không tính tab đang đóng.
const ACTIVE_TAB = '[data-active]:not([data-exiting])';

/** Số tab trên dải, không tính tab đang đóng. */
const countTabs = (viewport: HTMLElement) => viewport.querySelectorAll('[role="tab"]:not([data-exiting])').length;

/** Cuộn để tab đang chọn hiện trọn. */
const scrollActiveIntoView = (viewport: HTMLElement | null) =>
  viewport?.querySelector(ACTIVE_TAB)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });

// Đệm hai đầu của hàng mục (chỗ cho chân cong của tab): vùng cuộn rộng hơn phần chứa mục đúng bằng đệm mỗi bên.
const getInset = (el: HTMLElement) => Number.parseFloat(getComputedStyle(el.firstElementChild ?? el).paddingLeft) || 0;

// Vị trí dừng thay cho `left`: CSS ẩn chân trái khi tab đang chọn cách mép trái không quá 2 lần đệm, nên lùi lại cho
// đủ chân (dư 1px cho sai số làm tròn). Ở cuối dải cũng lùi, dù mục cuối bị khuất một phần.
const keepFoot = (el: HTMLElement, left: number) => {
  const tab = el.querySelector(ACTIVE_TAB);
  if (!tab) return left;
  const inset = getInset(el);
  const tabLeft = tab.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
  const gap = tabLeft - Math.min(left, el.scrollWidth - el.clientWidth);
  return gap >= 0 && gap <= 2 * inset ? tabLeft - 2 * inset - 1 : left;
};

// Độ lệch trái của mỗi mục so với gốc cuộn của vùng nhìn, không tính đệm.
const getItemLefts = (el: HTMLElement) => {
  const base = el.getBoundingClientRect().left - el.scrollLeft + getInset(el);
  return Array.from(el.firstElementChild?.children ?? [], c => c.getBoundingClientRect().left - base);
};

type ScrollArrowProps = { tooltip: string; disabled: boolean; onClick: () => void; children: ReactNode };

function ScrollArrow({ children, ...buttonProps }: ScrollArrowProps) {
  return (
    <m.div
      variants={fadeScale}
      initial="hidden"
      animate="visible"
      transition={TRANSITION_FAST}
      whileTap={buttonProps.disabled ? undefined : { scale: 0.9 }}
      // `flex`: hộp block sẽ sinh line box cao hơn nút, làm nút lệch lên so với tâm tab.
      style={{ display: 'flex', flexShrink: 0, alignSelf: 'center', marginLeft: 'var(--ds-tab-gap)' }}
    >
      <ActionIcon {...buttonProps}>{children}</ActionIcon>
    </m.div>
  );
}

type SettleOptions = Pick<TabScrollerProps, 'draggingRef' | 'isDragging'> & {
  viewportRef: RefObject<HTMLDivElement | null>;
  /** Khác 0 khi vòng lặp cuộn mượt đang chạy. */
  animRef: RefObject<number>;
  animateTo: (left: number, isClick: boolean) => void;
  measure: () => void;
};

/** Theo dõi dải tab và chỉnh lại khi đã yên (chân trái, tab vừa kéo). Trả về hàm báo người dùng đã đụng tới dải. */
function useSettleTabs(options: SettleOptions) {
  const { viewportRef, animRef, draggingRef, isDragging, animateTo, measure } = options;

  // Đã yên mà tab đang chọn mất chân trái thì chỉnh lại. Không chỉnh khi đang kéo tab, hoặc khi vòng lặp cuộn còn
  // chạy (sự kiện scroll kế tiếp sẽ hẹn lại).
  const settle = useCallback(() => {
    const el = viewportRef.current;
    if (!el || animRef.current || draggingRef?.current != null) return;
    const left = keepFoot(el, el.scrollLeft);
    if (left !== el.scrollLeft) animateTo(left, true);
  }, [viewportRef, animRef, animateTo, draggingRef]);

  // Một hẹn giờ chung cho `settle` và việc đưa tab đang chọn về sau khi kéo: lần hẹn sau thay lần trước.
  const timerRef = useRef(0);
  // Khác null trong khoảng chờ sau thả/Escape. `left`: vị trí dải trước khi người dùng đụng tới; `touched`: đã cuộn
  // hay nhấn trên dải.
  const dropRef = useRef<{ left: number; tabs: number; touched: boolean } | null>(null);

  // Gọi từ mọi sự kiện người dùng có thể cuộn hay nhắm vào dải; `scrollLeft` tự đổi thì không tính.
  const markTouched = useCallback(() => {
    if (dropRef.current) dropRef.current.touched = true;
  }, []);

  // Thả tab đúng chỗ cũ hay Escape không sinh sự kiện scroll/resize nào; thả lúc dải đang tự cuộn thì tab còn khuất một
  // phần mà `settle` không kéo về. Người dùng đã đụng tới dải từ lúc đó thì không đưa tab về nữa. Không truyền
  // `isDragging` thì không kéo được.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || isDragging !== false) return;
    window.clearTimeout(timerRef.current);
    const drop = { left: el.scrollLeft, tabs: countTabs(el), touched: false };
    dropRef.current = drop;
    // Đã nhấn/lăn thì chỉ chỉnh chân khi vừa đóng tab, vì lần đổi cỡ hàng tab trong lúc chờ đã bị `schedule` bỏ qua.
    const bringBack = () => {
      if (!drop.touched) scrollActiveIntoView(el);
      else if (el.scrollLeft !== drop.left || countTabs(el) === drop.tabs) return;
      settle();
    };
    timerRef.current = window.setTimeout(() => {
      bringBack();
      timerRef.current = window.setTimeout(() => {
        dropRef.current = null;
        bringBack();
      }, LATE_SCROLL_DELAY);
    }, DRAG_END_DELAY);
    return () => window.clearTimeout(timerRef.current);
  }, [viewportRef, isDragging, settle]);

  // Theo dõi cuộn và đổi cỡ: đo lại mũi tên và hẹn `settle`. Đóng tab bên trái chỉ làm hàng tab đổi cỡ, không sinh sự
  // kiện scroll.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    // Giới hạn còn một lần đo mỗi khung hình.
    let frame = 0;
    const schedule = () => {
      const drop = dropRef.current;
      // Đang chờ sau thả/Escape mà chưa ai đụng tới dải: xê dịch là phần cuộn dư của autoscroll, giữ lịch đưa tab về.
      // Đã đụng mà dải chưa xê dịch (tab còn trượt về) cũng giữ: chỉnh sớm sẽ đo sai, dải dịch dưới con trỏ đang nhấn.
      if (drop && !drop.touched) drop.left = el.scrollLeft;
      else if (el.scrollLeft !== drop?.left) {
        dropRef.current = null;
        window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(settle, SETTLE_DELAY);
      }
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };

    // Vùng nhìn đổi cỡ (cửa sổ, cỡ giao diện) có thể che tab đang chọn; hàng tab đổi cỡ thì không cần cuộn tới nó.
    const observer = new ResizeObserver(entries => {
      if (entries?.some(entry => entry.target === el)) scrollActiveIntoView(el);
      schedule();
    });
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    el.addEventListener('scroll', schedule, { passive: true });
    // Tab còn trượt về chỗ (transform của dnd-kit) thì số đo lúc đó sai: đo lại khi trượt xong.
    const onTransitionEnd = (e: TransitionEvent) => {
      if (e.propertyName === 'transform') schedule();
    };
    el.addEventListener('transitionend', onTransitionEnd);
    measure();

    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', schedule);
      el.removeEventListener('transitionend', onTransitionEnd);
      cancelAnimationFrame(frame);
      window.clearTimeout(timerRef.current);
    };
  }, [viewportRef, measure, settle]);

  return markTouched;
}

/**
 * Vùng cuộn ngang; khi tràn có hai nút mũi tên đứng sau khung nhìn (mép trái nội dung không bao giờ dịch), mỗi lần
 * bấm sẽ cuộn để căn một tab vào mép trái.
 * Theo dõi phần tràn bằng scroll + ResizeObserver và gỡ mọi listener/observer/frame khi component bị gỡ.
 */
function TabScroller({ ref, draggingRef, isDragging, children }: TabScrollerProps) {
  const { t } = useTranslation('common');
  const viewportRef = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => viewportRef.current as HTMLDivElement, []);

  const reducedMotion = useReducedMotion();
  const [state, setState] = useState<ScrollState>({ overflow: false, atStart: true, atEnd: true, more: false });

  // Bộ điều khiển cuộn mượt (chỉ dùng ref, không dùng state): một vòng lặp rAF chạy khi scrollLeft đang tiến đến targetRef.
  const targetRef = useRef(0);
  const animRef = useRef(0);
  const lastTimeRef = useRef(0);
  // Khác null khi vòng lặp đang chạy theo lần bấm mũi tên; null khi theo con lăn.
  const tweenRef = useRef<{ from: number; start: number; easeIn: boolean } | null>(null);
  // Vị trí dạng số thực: trình duyệt có thể làm tròn scrollLeft thành số nguyên, khiến mất các bước nhỏ hơn một pixel.
  const posRef = useRef(0);
  // Đích là điểm cuối: giới hạn lại ở mỗi khung hình vì hiện/ẩn mũi tên có thể đổi kích thước vùng nhìn giữa lúc cuộn.
  const toEndRef = useRef(false);

  // Vị trí đang hướng tới: đích của chuyển động đang chạy, hoặc vị trí hiện tại khi đứng yên.
  const getHeading = useCallback((el: HTMLElement) => (animRef.current ? targetRef.current : el.scrollLeft), []);

  // Tính lại từ DOM và chỉ cập nhật state khi giá trị thay đổi. Khi đang chuyển động, xét theo đích để mũi tên
  // phản hồi ngay khi cuộn tiến đến (hoặc rời khỏi) mép, không phải đợi đoạn giảm tốc chậm kết thúc.
  const measure = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = getHeading(el);
    const next: ScrollState = {
      overflow: max > EPS,
      atStart: pos <= EPS,
      atEnd: pos >= keepFoot(el, max) - EPS,
      more: pos < max - EPS,
    };
    setState(prev =>
      prev.overflow === next.overflow &&
      prev.atStart === next.atStart &&
      prev.atEnd === next.atEnd &&
      prev.more === next.more
        ? prev
        : next
    );
  }, [getHeading]);

  // Mũi tên vừa chiếm chỗ làm vùng nhìn hẹp lại (sau khi nơi dùng đã cuộn tới tab đang chọn): cuộn lại cho hiện trọn.
  useLayoutEffect(() => {
    if (state.overflow) scrollActiveIntoView(viewportRef.current);
  }, [state.overflow]);

  const step = useCallback(function tick(now: number) {
    const el = viewportRef.current;
    if (!el) return;
    if (toEndRef.current) targetRef.current = el.scrollWidth - el.clientWidth;
    const target = targetRef.current;
    const tween = tweenRef.current;
    // Timestamp của khung hình có thể sớm hơn thời điểm sự kiện: không để thời gian âm kéo nội dung đi lùi.
    const dt = Math.max(0, now - lastTimeRef.current);
    lastTimeRef.current = now;
    if (tween) {
      const p = Math.min(Math.max((now - tween.start) / CLICK_DURATION, 0), 1);
      const eased = tween.easeIn ? (1 - Math.cos(Math.PI * p)) / 2 : Math.sin((Math.PI / 2) * p);
      posRef.current = p < 1 ? tween.from + (target - tween.from) * eased : target;
    } else {
      posRef.current += (target - posRef.current) * (1 - Math.exp(-dt / TAU));
    }
    if (Math.abs(target - posRef.current) < STOP_DISTANCE) {
      el.scrollLeft = target;
      animRef.current = 0;
      return;
    }
    el.scrollLeft = posRef.current;
    animRef.current = requestAnimationFrame(tick);
  }, []);

  // Cuộn đến `left` (đã giới hạn); vòng lặp đang chạy sẽ nhận đích mới.
  const animateTo = useCallback(
    (left: number, isClick: boolean) => {
      const el = viewportRef.current;
      if (!el) return;
      const max = el.scrollWidth - el.clientWidth;
      targetRef.current = Math.min(Math.max(0, left), max);
      // `>` chứ không `>=`: đích giữ chân tab của `keepFoot` có thể đúng bằng `max - 1`, không được kéo về cuối.
      toEndRef.current = left > max - EPS;
      if (reducedMotion) {
        el.scrollLeft = targetRef.current;
        return;
      }
      const idle = !animRef.current;
      if (idle) {
        posRef.current = el.scrollLeft;
        lastTimeRef.current = performance.now();
        animRef.current = requestAnimationFrame(step);
      }
      // Bấm khi đang cuộn thì chỉ giảm tốc và tính giờ từ khung hình trước đó, để nội dung không khựng.
      tweenRef.current = isClick ? { from: posRef.current, start: lastTimeRef.current, easeIn: idle } : null;
      // Cập nhật mũi tên ngay theo đích mới.
      measure();
    },
    [reducedMotion, step, measure]
  );

  useEffect(() => () => cancelAnimationFrame(animRef.current), []);

  const markTouched = useSettleTabs({ viewportRef, animRef, draggingRef, isDragging, animateTo, measure });

  const onClickScrollRight = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    markTouched();
    const items = Array.from(el.firstElementChild?.children ?? []);
    const lefts = getItemLefts(el);
    const current = getHeading(el);
    const edge = current + el.clientWidth - 2 * getInset(el);
    // Mục đầu tiên chưa hiện trọn ở mép phải sẽ trở thành tab đầu tiên cần hiện.
    const index = items.findIndex((c, i) => lefts[i] + c.getBoundingClientRect().width > edge + EPS);
    if (index < 0) return;
    let target = keepFoot(el, lefts[index]);
    // Lùi cho đủ chân thì không tiến được (vùng nhìn chỉ vừa tab đang chọn): đi qua hẳn tab đó.
    if (target !== lefts[index] && target <= current + EPS) {
      target = lefts[index] + items[index].getBoundingClientRect().width;
    }
    animateTo(target, true);
  }, [markTouched, getHeading, animateTo]);

  const onClickScrollLeft = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    markTouched();
    const lefts = getItemLefts(el);
    const current = getHeading(el);
    const target = current - (el.clientWidth - 2 * getInset(el));
    let index = lefts.findIndex(left => left >= target - EPS);
    // Nếu vẫn ở vị trí cũ thì lùi thêm một mục.
    if (index >= 0 && lefts[index] >= current - EPS) index -= 1;
    animateTo(keepFoot(el, lefts[index] ?? 0), true);
  }, [markTouched, getHeading, animateTo]);

  // Cuộn bánh xe theo chiều dọc sẽ cuộn ngang; cộng dồn delta vào đích đang chạy. Khi đang nghỉ, bắt đầu từ
  // scrollLeft hiện tại (có thể đã bị thay đổi bên ngoài, chẳng hạn bởi scrollIntoView hoặc dnd-kit autoscroll).
  const onWheelViewport = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      markTouched();
      if (Math.abs(e.deltaX) >= 1) return;
      animateTo(getHeading(e.currentTarget) + e.deltaY, false);
    },
    [markTouched, getHeading, animateTo]
  );

  return (
    <>
      <div
        ref={viewportRef}
        className={chrome.viewport}
        onWheel={onWheelViewport}
        onPointerDownCapture={markTouched}
        onKeyDownCapture={markTouched}
        // Tab từ ngoài vào dải: trình duyệt tự cuộn tới tab nhận focus, `keydown` lại nằm ngoài dải.
        onFocus={markTouched}
        data-overflow={state.overflow || undefined}
        data-scrolled={!state.atStart || undefined}
        data-more={state.more || undefined}
        style={{
          flex: '0 1 auto',
          minWidth: 0,
          // Không tràn thì không làm vùng cuộn: lớp cuộn bị làm tròn khác khung nội dung, lệch ≤ 1px ở tỉ lệ 125-175%.
          overflowX: state.overflow ? 'auto' : 'hidden',
          overflowY: 'hidden',
          scrollbarWidth: 'none',
        }}
      >
        {children}
      </div>
      {state.overflow && (
        <>
          <ScrollArrow onClick={onClickScrollLeft} disabled={state.atStart} tooltip={t('tab.scrollLeft')}>
            <ChevronLeft />
          </ScrollArrow>
          <ScrollArrow onClick={onClickScrollRight} disabled={state.atEnd} tooltip={t('tab.scrollRight')}>
            <ChevronRight />
          </ScrollArrow>
        </>
      )}
    </>
  );
}
export default TabScroller;
