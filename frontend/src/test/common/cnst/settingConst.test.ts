import { describe, expect, it } from 'vitest';
import { FONTS, LANGUAGES } from '@/common/cnst/settingConst';

const files = import.meta.glob('/src/locales/*/components/modals/settingModal.json', { eager: true }) as Record<
  string,
  { default: { option: { font: Record<string, string> } } }
>;

describe('font labels in settingModal.json', () => {
  it('has one file per language', () => {
    expect(Object.keys(files)).toHaveLength(LANGUAGES.length);
  });

  it.each(LANGUAGES)('%s labels every font key', language => {
    const entry = Object.entries(files).find(([path]) => path.includes(`/locales/${language}/`));
    const labels = entry?.[1].default.option.font ?? {};
    for (const font of FONTS) expect(labels[font], `${language}:${font}`).toBeTruthy();
  });
});
