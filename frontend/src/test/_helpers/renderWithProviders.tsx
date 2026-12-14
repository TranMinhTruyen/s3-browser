import NiceModal from '@ebay/nice-modal-react';
import { createTheme, MantineProvider, Popover } from '@mantine/core';
import { type RenderOptions, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/locales/i18n';

// jsdom không tính layout nên Mantine tưởng ô Select đã cuộn khỏi màn hình và ẩn dropdown; từ 9.9.1 nó ẩn thêm bằng
// `visibility: hidden`, làm option mất accessible name và `getByRole('option', { name })` không tìm thấy.
const testTheme = createTheme({ components: { Popover: Popover.extend({ defaultProps: { hideDetached: false } }) } });

export function renderWithProviders(ui: ReactElement, options?: Omit<RenderOptions, 'wrapper'>) {
  return render(ui, {
    wrapper: ({ children }) => (
      <MantineProvider theme={testTheme}>
        <I18nextProvider i18n={i18n}>
          <NiceModal.Provider>{children}</NiceModal.Provider>
        </I18nextProvider>
      </MantineProvider>
    ),
    ...options,
  });
}
