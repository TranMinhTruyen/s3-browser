import { ChevronLeft, ChevronRight } from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import {
  type ReactNode,
  type Ref,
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

type TabScrollerProps = {
  /** Trỏ đến vùng cuộn (dùng cho scrollIntoView / phần tử cuộn cha của dnd-kit). */
  ref?: Ref<HTMLDivElement | null>;
  children: ReactNode;
};

type ScrollState = { overflow: boolean; atStart: boolean; atEnd: boolean };

// Sai số nhỏ hơn một pixel khi so sánh vị trí cuộn.
const EPS = 1;
// Con lăn: quãng đường còn lại giảm theo hệ số 1/e sau mỗi TAU (ms), không phụ thuộc tốc độ khung hình.
const TAU = 90;
// Bấm mũi tên: thời lượng cố định (ms) nên không có đuôi chậm dần.
const CLICK_DURATION = 300;
// Dừng chuyển động (và khớp về đích) khi khoảng cách nhỏ hơn số px này.
const STOP_DISTANCE = 0.5;

/** Cuộn để tab đang chọn (không tính tab đang đóng) hiện trọn. */
const scrollActiveIntoView = (viewport: HTMLElement | null) =>
  viewport?.querySelector('[data-active]:not([data-exiting])')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });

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

/**
 * Vùng cuộn ngang; khi tràn có hai nút mũi tên đứng sau khung nhìn (mép trái nội dung không bao giờ dịch), mỗi lần
 * bấm sẽ cuộn để căn một tab vào mép trái.
 * Theo dõi phần tràn bằng scroll + ResizeObserver và gỡ mọi listener/observer/frame khi component bị gỡ.
 */
function TabScroller({ ref, children }: TabScrollerProps) {
  const { t } = useTranslation('common');
  const viewportRef = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => viewportRef.current as HTMLDivElement, []);

  const reducedMotion = useReducedMotion();
  const [state, setState] = useState<ScrollState>({ overflow: false, atStart: true, atEnd: true });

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
    const next: ScrollState = { overflow: max > EPS, atStart: pos <= EPS, atEnd: pos >= max - EPS };
    setState(prev =>
      prev.overflow === next.overflow && prev.atStart === next.atStart && prev.atEnd === next.atEnd ? prev : next
    );
  }, [getHeading]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    // Giới hạn còn một lần đo mỗi khung hình.
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };

    // Vùng nhìn đổi cỡ (cửa sổ, cỡ giao diện) có thể che tab đang chọn; hàng tab đổi cỡ thì chỉ cần đo lại.
    const observer = new ResizeObserver(entries => {
      if (entries?.some(entry => entry.target === el)) scrollActiveIntoView(el);
      schedule();
    });
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    el.addEventListener('scroll', schedule, { passive: true });
    measure();

    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', schedule);
      cancelAnimationFrame(frame);
    };
  }, [measure]);

  // Mũi tên vừa chiếm chỗ làm vùng nhìn hẹp lại (sau khi nơi dùng đã cuộn tới tab đang chọn): cuộn lại cho hiện trọn.
  useLayoutEffect(() => {
    if (state.overflow) scrollActiveIntoView(viewportRef.current);
  }, [state.overflow]);

  // Đệm hai đầu của hàng mục (chỗ cho chân cong của tab): vùng cuộn rộng hơn phần chứa mục đúng bằng đệm mỗi bên.
  const getInset = useCallback(
    (el: HTMLElement) => Number.parseFloat(getComputedStyle(el.firstElementChild ?? el).paddingLeft) || 0,
    []
  );

  // Độ lệch trái của mỗi mục so với gốc cuộn của vùng nhìn, không tính đệm.
  const getItemLefts = useCallback(
    (el: HTMLElement) => {
      const base = el.getBoundingClientRect().left - el.scrollLeft + getInset(el);
      return Array.from(el.firstElementChild?.children ?? [], c => c.getBoundingClientRect().left - base);
    },
    [getInset]
  );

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
      toEndRef.current = left >= max - EPS;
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

  const onClickScrollRight = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const items = Array.from(el.firstElementChild?.children ?? []);
    const lefts = getItemLefts(el);
    const edge = getHeading(el) + el.clientWidth - 2 * getInset(el);
    // Mục đầu tiên chưa hiện trọn ở mép phải sẽ trở thành tab đầu tiên cần hiện.
    const index = items.findIndex((c, i) => lefts[i] + c.getBoundingClientRect().width > edge + EPS);
    if (index >= 0) animateTo(lefts[index], true);
  }, [getItemLefts, getHeading, getInset, animateTo]);

  const onClickScrollLeft = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const lefts = getItemLefts(el);
    const current = getHeading(el);
    const target = current - (el.clientWidth - 2 * getInset(el));
    let index = lefts.findIndex(left => left >= target - EPS);
    // Nếu vẫn ở vị trí cũ thì lùi thêm một mục.
    if (index >= 0 && lefts[index] >= current - EPS) index -= 1;
    animateTo(lefts[index] ?? 0, true);
  }, [getItemLefts, getHeading, getInset, animateTo]);

  // Cuộn bánh xe theo chiều dọc sẽ cuộn ngang; cộng dồn delta vào đích đang chạy. Khi đang nghỉ, bắt đầu từ
  // scrollLeft hiện tại (có thể đã bị thay đổi bên ngoài, chẳng hạn bởi scrollIntoView hoặc dnd-kit autoscroll).
  const onWheelViewport = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (Math.abs(e.deltaX) >= 1) return;
      animateTo(getHeading(e.currentTarget) + e.deltaY, false);
    },
    [getHeading, animateTo]
  );

  return (
    <>
      <div
        ref={viewportRef}
        onWheel={onWheelViewport}
        data-overflow={state.overflow || undefined}
        data-scrolled={!state.atStart || undefined}
        style={{ flex: '0 1 auto', minWidth: 0, overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none' }}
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
