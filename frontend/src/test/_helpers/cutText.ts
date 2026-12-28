import { fireEvent, waitFor } from '@testing-library/react';

/**
 * Rê chuột vào một phần tử chữ đang bị cắt (jsdom không có layout nên giả lập chữ rộng hơn khung) và trả về tooltip.
 * Tìm bằng querySelector và chờ lâu hơn mặc định để không chập chờn khi chạy cả bộ.
 */
export async function hoverCutText(element: Element): Promise<HTMLElement> {
  Object.defineProperty(element, 'scrollWidth', { configurable: true, value: 200 });
  Object.defineProperty(element, 'clientWidth', { configurable: true, value: 100 });
  fireEvent.mouseEnter(element);
  return waitFor(
    () => {
      const tooltip = document.querySelector<HTMLElement>('[role="tooltip"]');
      if (!tooltip) throw new Error('no tooltip');
      return tooltip;
    },
    { timeout: 3000 }
  );
}
