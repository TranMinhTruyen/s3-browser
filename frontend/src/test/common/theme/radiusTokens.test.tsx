import { ActionIcon, Button, Checkbox, CloseButton } from '@mantine/core';
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import tree from '@/components/display/mongoView/MongoTree.module.css';
import erd from '@/pages/erd/components/ErdCanvas.module.css';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { cascaded, styleRules } from '@/test/_helpers/styleRules';
import '@/common/theme/design.css';
import '@/style.css';

// SP-22 F16: mọi hộp chữ nhật bo bằng góc của tab, ô cao tới 22px giữ 0.5rem. Độ bo nhìn thấy thật kiểm ở VF-MGD-18.
const MD = 'var(--ds-radius-md)';
const SM = 'var(--ds-radius-sm)';
const PILL = 'var(--ds-radius-pill)';

/** Gắn một phần tử (kèm class, thuộc tính) vào `parent` để xét luật CSS áp lên nó. */
const mount = (className: string, attributes: Record<string, string> = {}, parent: Element = document.body) => {
  const element = document.createElement('div');
  element.className = className;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  parent.append(element);
  return element;
};

const styleOf = (element: Element, property: string) => cascaded(element, property).trim();

/** Luật của thư viện nạp sau stylesheet của app, như lúc chạy thật. */
const libraryRule = (css: string) => {
  const style = document.createElement('style');
  style.dataset.testLibrary = '';
  style.textContent = css;
  document.head.append(style);
};

afterEach(() => {
  document.body.innerHTML = '';
  for (const style of document.querySelectorAll('style[data-test-library]')) style.remove();
});

describe('SP-22 F16 bước 1: token bo góc', () => {
  it('takes the tab corner as the Mantine md, lg and default radius', () => {
    const names = [
      '--ds-radius-md',
      '--ds-radius-sm',
      '--mantine-radius-md',
      '--mantine-radius-lg',
      '--mantine-radius-default',
      '--mantine-radius-sm',
      '--mantine-radius-xl',
    ];

    expect(Object.fromEntries(names.map(name => [name, styleOf(document.documentElement, name)]))).toEqual({
      '--ds-radius-md': '0.6875rem',
      '--ds-radius-sm': '0.5rem',
      '--mantine-radius-md': MD,
      '--mantine-radius-lg': MD,
      '--mantine-radius-default': MD,
      '--mantine-radius-sm': SM,
      '--mantine-radius-xl': PILL,
    });
  });

  it('declares --ds-radius-lg nowhere', () => {
    const declaring = styleRules(() => true)
      .filter(rule => rule.style.getPropertyValue('--ds-radius-lg'))
      .map(rule => rule.selectorText);

    expect(declaring).toEqual([]);
  });

  it('rounds a list row like the tab', () => {
    expect(styleOf(mount('ds-row'), 'border-radius')).toBe(MD);
  });
});

describe('SP-22 F16 bước 2: ô nhỏ giữ 0.5rem', () => {
  const radiusToken = (element: Element) => styleOf(element, '--mantine-radius-default');

  it('lowers the default radius on the small boxes only', () => {
    const actionIcon = (size: string) => mount('mantine-ActionIcon-root', { 'data-size': size });

    // Rỗng = phần tử theo bo mặc định của app.
    expect({
      checkbox: radiusToken(mount('mantine-Checkbox-input')),
      closeButton: radiusToken(mount('mantine-CloseButton-root')),
      actionIconXs: radiusToken(actionIcon('xs')),
      actionIconSm: radiusToken(actionIcon('sm')),
      actionIconMd: radiusToken(actionIcon('md')),
      actionIconLg: radiusToken(actionIcon('lg')),
      button: radiusToken(mount('mantine-Button-root')),
    }).toEqual({
      checkbox: SM,
      closeButton: SM,
      actionIconXs: SM,
      actionIconSm: SM,
      actionIconMd: '',
      actionIconLg: '',
      button: '',
    });
  });

  it('reaches the elements that Mantine really renders', () => {
    renderWithProviders(
      <>
        <Checkbox aria-label="checkbox" />
        <CloseButton aria-label="close" />
        {['xs', 'sm', 'md', 'lg'].map(size => (
          <ActionIcon key={size} size={size} aria-label={size} />
        ))}
        <Button>button</Button>
      </>
    );
    const button = (name: string) => screen.getByRole('button', { name });

    expect({
      checkbox: radiusToken(screen.getByRole('checkbox', { name: 'checkbox' })),
      close: radiusToken(button('close')),
      xs: radiusToken(button('xs')),
      sm: radiusToken(button('sm')),
      md: radiusToken(button('md')),
      lg: radiusToken(button('lg')),
      button: radiusToken(button('button')),
    }).toEqual({ checkbox: SM, close: SM, xs: SM, sm: SM, md: '', lg: '', button: '' });
  });

  it('keeps the small buttons of a Tree row at 0.5rem', () => {
    expect(styleOf(mount(tree.rowButton), 'border-radius')).toBe(SM);
  });
});

describe('SP-22 F16 bước 3, 5: khối code và nút trong toast', () => {
  it('rounds a code block like the tab although the Mantine rule comes later', () => {
    libraryRule('.m_test-code { border-radius: var(--mantine-radius-sm); }');

    expect(styleOf(mount('mantine-Code-root m_test-code'), 'border-radius')).toBe(MD);
  });

  it('rounds the toast button like the tab and keeps its height', () => {
    libraryRule('[data-sonner-toast][data-styled="true"] [data-button] { border-radius: 4px; height: 24px; }');
    const toaster = mount('', { 'data-sonner-toaster': '' });
    const toast = mount('', { 'data-sonner-toast': '', 'data-styled': 'true' }, toaster);
    const button = mount('', { 'data-button': '' }, toast);

    expect({ radius: styleOf(button, 'border-radius'), height: styleOf(button, 'height') }).toEqual({
      radius: MD,
      height: '1.5rem',
    });
  });
});

describe('SP-22 F16 bước 4: nơi tự đặt bo (CSS module)', () => {
  it.each([
    ['node ERD', () => mount(erd.node)],
    ['bản đồ nhỏ ERD', () => mount('react-flow__minimap', {}, mount(erd.flow))],
    ['ô tên field mới', () => mount(tree.addName)],
    ['ô giá trị field mới', () => mount(tree.addValue)],
  ])('rounds %s like the tab', (_name, build) => {
    expect(styleOf(build(), 'border-radius')).toBe(MD);
  });
});

describe('RG-F16-01: viên thuốc và ô tìm giữ như cũ', () => {
  it('keeps the pill, floating bar and search radius tokens', () => {
    expect({
      pillToken: styleOf(document.documentElement, '--ds-radius-pill'),
      searchRadius: styleOf(document.documentElement, '--mantine-radius-xl'),
      xsRadius: styleOf(document.documentElement, '--mantine-radius-xs'),
      pill: styleOf(mount('ds-pill'), 'border-radius'),
      float: styleOf(mount('ds-float'), 'border-radius'),
    }).toEqual({
      pillToken: '624.9375rem',
      searchRadius: PILL,
      xsRadius: '0.3125rem',
      pill: PILL,
      float: PILL,
    });
  });

  it('keeps a pill button a pill even when it is a small box', () => {
    const icon = mount('mantine-ActionIcon-root ds-pill', { 'data-size': 'sm' });

    expect(styleOf(icon, 'border-radius')).toBe(PILL);
  });
});
