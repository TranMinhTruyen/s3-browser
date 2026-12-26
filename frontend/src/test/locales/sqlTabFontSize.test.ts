import { describe, expect, it } from 'vitest';
import de from '@/locales/de/pages/sql/sqlTab.json';
import en from '@/locales/en/pages/sql/sqlTab.json';
import ja from '@/locales/ja/pages/sql/sqlTab.json';
import ru from '@/locales/ru/pages/sql/sqlTab.json';
import vi from '@/locales/vi/pages/sql/sqlTab.json';
import zhCN from '@/locales/zh-CN/pages/sql/sqlTab.json';
import zhTW from '@/locales/zh-TW/pages/sql/sqlTab.json';

describe('sqlTab font size keys (F5)', () => {
  it('has the English label of the plan', () => {
    expect(en.tooltip).toHaveProperty('fontSize', 'Editor font size (8–32 px)');
  });

  it.each(Object.entries({ en, vi, ja, ru, de, 'zh-CN': zhCN, 'zh-TW': zhTW }))(
    '%s has tooltip.fontSize and dropped the two A button keys',
    (_language, locale) => {
      const tooltip: Record<string, string> = locale.tooltip;

      expect(tooltip.fontSize).toBeTruthy();
      expect(tooltip).not.toHaveProperty('fontDecrease');
      expect(tooltip).not.toHaveProperty('fontIncrease');
    }
  );
});
