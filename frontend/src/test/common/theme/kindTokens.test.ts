import { afterEach, describe, expect, it } from 'vitest';
import { declared, styleRules } from '@/test/_helpers/styleRules';
import '@/common/theme/design.css';

// SP-22 F6 bước 1: token màu icon theo loại. jsdom không tính `light-dark` (build tách thành luật
// theo `data-mantine-color-scheme`), giá trị hiển thị kiểm ở VF-MGD-11.
const matchesBody = (selector: string) => {
  try {
    return document.body.matches(selector);
  } catch {
    return false; // selector pseudo-element jsdom không hiểu
  }
};

const token = (scheme: 'light' | 'dark', name: string) => {
  document.documentElement.setAttribute('data-mantine-color-scheme', scheme);
  return declared(styleRules(matchesBody), name).replace(/\s+/g, ' ').trim();
};

const colour = (name: string, shade: number) => `var(--mantine-color-${name}-${shade})`;

describe('design.css kind tokens', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-mantine-color-scheme');
  });

  it.each([
    ['database', colour('violet', 8), colour('violet', 4)],
    ['schema', colour('grape', 8), colour('grape', 4)],
    ['view', colour('teal', 8), colour('teal', 4)],
    ['index', colour('orange', 8), colour('orange', 4)],
    ['trigger', colour('red', 8), colour('red', 4)],
    ['group', colour('yellow', 9), colour('yellow', 4)],
    ['table', 'var(--ds-accent)', 'var(--ds-accent)'],
  ])('declares --ds-kind-%s for both colour schemes', (kind, light, dark) => {
    expect(token('light', `--ds-kind-${kind}`)).toBe(light);
    expect(token('dark', `--ds-kind-${kind}`)).toBe(dark);
  });
});
