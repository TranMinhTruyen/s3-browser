import type { SplitterPaneSize } from '@mantine/hooks';
import { useLayoutEffect, useRef, useState } from 'react';

const getRootPx = () => Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

// Bề rộng mặc định và nhỏ nhất của thanh điều hướng, tính theo % vùng chia.
const NAVBAR_PERCENT = 18;

/**
 * Props cho `Splitter` (`splitter`) và `Splitter.Pane` của thanh điều hướng (`pane`). Cỡ luôn theo % nên co giãn cùng cửa
 * sổ; sàn là 18% hoặc 15rem (miw của pane) khi 18% hẹp hơn, để thanh chia không có đoạn kéo đứng yên.
 */
export function useNavbarSplit() {
  const ref = useRef<HTMLDivElement>(null);
  const [min, setMin] = useState(NAVBAR_PERCENT);
  const [chosen, setChosen] = useState(NAVBAR_PERCENT);

  useLayoutEffect(() => {
    const el = ref.current as HTMLDivElement;
    const measure = () => {
      const { width } = el.getBoundingClientRect();
      // Bằng 0 khi workspace đang ẩn: giữ sàn đo lần trước.
      if (width) setMin(Math.max(NAVBAR_PERCENT, (15 * getRootPx() * 100) / width));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);

  const size = Math.max(chosen, min);

  return {
    splitter: {
      ref,
      sizes: [size, 100 - size],
      // Mọi cỡ khai bằng số nên Splitter trả về số.
      onSizeChange: ([next]: SplitterPaneSize[]) => setChosen(next as number),
    },
    pane: { defaultSize: NAVBAR_PERCENT, min },
  };
}
