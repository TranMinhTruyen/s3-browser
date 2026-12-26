import { screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import TabScroller from '@/components/tabs/TabScroller';
import { fillsByName } from '@/test/_helpers/buttonFill';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);

// jsdom không có layout: giả một vùng cuộn đang ở giữa để cả hai mũi tên cùng hiện. File riêng vì
// `TabScroller.test.tsx` thay `ActionIcon` bằng nút thường.
const metrics = { scrollWidth: 400, clientWidth: 250, scrollLeft: 50 };

describe('TabScroller with the real ActionIcon', () => {
  beforeAll(() => {
    for (const [prop, value] of Object.entries(metrics)) {
      Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, get: () => value, set: () => {} });
    }
  });

  afterAll(() => {
    for (const prop of Object.keys(metrics)) delete (HTMLElement.prototype as unknown as Record<string, unknown>)[prop];
  });

  it('SP-22 F8: fills both scroll chevrons gray', () => {
    renderWithProviders(
      <TabScroller>
        <div />
      </TabScroller>
    );

    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(fillsByName('Scroll left', 'Scroll right')).toEqual({ 'Scroll left': 'gray', 'Scroll right': 'gray' });
  });
});
