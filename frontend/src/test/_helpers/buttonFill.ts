import { screen } from '@testing-library/react';

/**
 * Màu nền đặc người dùng thấy trên một nút Mantine (`Button`, `ActionIcon`): tên màu khi nút `filled`, không
 * bị `ds-quiet` che và không còn `data-danger`; ngược lại là mô tả trạng thái thật để thông báo lỗi đọc được.
 */
export function fillOf(button: Element): string {
  const { style } = button as HTMLElement;
  const background = style.getPropertyValue('--button-bg') || style.getPropertyValue('--ai-bg');
  const variant = button.getAttribute('data-variant');
  const colour = /^var\(--mantine-color-(\w+)-filled\)$/.exec(background)?.[1];
  const extra = [button.classList.contains('ds-quiet') && 'ds-quiet', button.hasAttribute('data-danger') && 'danger']
    .filter(Boolean)
    .join(' ');
  const fill = variant === 'filled' && colour ? colour : `${variant}:${background}`;
  return extra ? `${fill} ${extra}` : fill;
}

/** `fillOf` theo tên nút, để một assert chỉ ra mọi nút sai màu. */
export const fillsByName = (...names: string[]) =>
  Object.fromEntries(names.map(name => [name, fillOf(screen.getByRole('button', { name }))]));
