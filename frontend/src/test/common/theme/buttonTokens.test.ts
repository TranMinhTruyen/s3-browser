import { afterEach, describe, expect, it } from 'vitest';
import { declared, styleRules } from '@/test/_helpers/styleRules';
import '@/common/theme/design.css';

// SP-22 F7 bước 1: xanh lá và xám đủ tương phản với chữ trắng, chỉ trên nút. Màu thật kiểm ở VF-MGD-09.
const elementWith = (className: string) => {
  const element = document.createElement('button');
  element.className = className;
  document.body.append(element);
  return element;
};

const tokenOf = (element: Element, name: string) =>
  declared(
    styleRules(selector => {
      try {
        return element.matches(selector);
      } catch {
        return false;
      }
    }),
    name
  ).trim();

describe('design.css filled button tokens', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it.each(['mantine-Button-root', 'mantine-ActionIcon-root'])('darkens green and gray fills on .%s', className => {
    const element = elementWith(className);

    expect(tokenOf(element, '--mantine-color-green-filled')).toBe('#1f7a33');
    expect(tokenOf(element, '--mantine-color-green-filled-hover')).toBe('#19662b');
    expect(tokenOf(element, '--mantine-color-gray-filled')).toBe('#6e6e73');
    expect(tokenOf(element, '--mantine-color-gray-filled-hover')).toBe('#515154');
    // Badge, chữ trạng thái không đổi màu theo.
    const badge = elementWith('mantine-Badge-root');
    expect(tokenOf(badge, '--mantine-color-green-filled')).toBe('');
    expect(tokenOf(badge, '--mantine-color-gray-filled')).toBe('');
  });
});
