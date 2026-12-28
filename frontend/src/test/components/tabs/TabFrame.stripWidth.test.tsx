import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TabFrame from '@/components/tabs/TabFrame';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { cascaded } from '@/test/_helpers/styleRules';
// Đủ stylesheet toàn cục như main.tsx: luật nào ở đó cũng có thể ghi đè bề rộng của dải.
import '@/style.css';
import '@mantine/core/styles.css';
import '@/common/theme/design.css';

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);

const TABS = ['a', 'b', 'c'];
const getTabIds = () => TABS;
const renderLabel = (id: string) => <span>label {id}</span>;

function renderFrame() {
  renderWithProviders(
    <TabFrame
      tabIds={TABS}
      activeTab="a"
      closable
      renderLabel={renderLabel}
      getTabIds={getTabIds}
      onChangeTab={vi.fn()}
      addTab={vi.fn()}
      closeTab={vi.fn()}
      moveTab={vi.fn()}
    />
  );
  const list = screen.getByRole('tablist');
  return { list, scroller: list.firstElementChild as HTMLElement };
}

/** jsdom không tính layout: cho khung cuộn hẹp hơn hàng tab rồi để TabScroller đo lại và hiện hai mũi tên. */
async function overflow(scroller: HTMLElement) {
  Object.defineProperty(scroller, 'scrollWidth', { configurable: true, value: 800 });
  Object.defineProperty(scroller, 'clientWidth', { configurable: true, value: 300 });
  scroller.dispatchEvent(new Event('scroll'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Scroll right' })).toBeInTheDocument());
}

/** Bề rộng có hiệu lực của dải: style inline thắng stylesheet. */
const effective = (element: HTMLElement, property: string) =>
  element.style.getPropertyValue(property) || cascaded(element, property);

// SP-22 V61-1: viewport cuộn rộng lẻ px thì `clientWidth` bị làm tròn, ở cuối dải khe từ tab cuối tới nút "<" lệch khe
// giữa hai tab tới 0,5px. Bề rộng dải phải là số px nguyên, làm tròn xuống để dải không rộng hơn khung chứa.
describe('SP-22 V61-1: the tab strip is a whole number of pixels wide', () => {
  function expectWholePixelWidth(list: HTMLElement) {
    expect(effective(list, 'width').replace(/\s/g, '')).toBe('round(down,100%,1px)');
    // min-width, max-width thắng width: không luật nào được đặt lại bề rộng lẻ.
    expect(['', '0', '0px']).toContain(effective(list, 'min-width'));
    expect(['', 'none']).toContain(effective(list, 'max-width'));
  }

  it('rounds the strip width down to whole pixels while the tabs fit', () => {
    const { list } = renderFrame();

    expectWholePixelWidth(list);
  });

  it('keeps that width once the tabs overflow and the scroll arrows appear', async () => {
    const { list, scroller } = renderFrame();
    await overflow(scroller);

    expectWholePixelWidth(list);
  });
});
