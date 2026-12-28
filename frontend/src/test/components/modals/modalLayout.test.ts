import { describe, expect, it } from 'vitest';
import { MODAL_CHROME_HEIGHT } from '@/components/modals/modalLayout';

describe('modalLayout', () => {
  it('reserves a rem height for the header, two borders and the footer (at least 98px)', () => {
    expect(MODAL_CHROME_HEIGHT).toMatch(/^\d+(\.\d+)?rem$/);
    expect(Number.parseFloat(MODAL_CHROME_HEIGHT) * 16).toBeGreaterThanOrEqual(98);
  });
});
