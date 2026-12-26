import { describe, expect, it } from 'vitest';
import { STRIP_STYLE, TAB_HEIGHT, TAB_WIDTH } from '@/components/tabs/tabConst';

describe('tabConst (UI-12: one tab size and strip shape for S3, SQL and ERD)', () => {
  it.each([
    // Chiều cao làm tròn px chẵn để nhãn không lệch tâm.
    ['TAB_HEIGHT', TAB_HEIGHT, 'calc(round(nearest, 2.125rem, 2px))'],
    ['TAB_WIDTH', TAB_WIDTH, '12.5rem'],
  ])('%s', (_name, value, expected) => {
    expect(value).toBe(expected);
  });

  it('joins the selected tab across the gap and lets the first foot spill 1px past the strip', () => {
    expect(STRIP_STYLE).toEqual({ '--chrome-join': 'calc(var(--ds-tab-gap) + 1px)', '--chrome-spill-start': '1px' });
  });
});
