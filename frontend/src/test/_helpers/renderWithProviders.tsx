import NiceModal from '@ebay/nice-modal-react';
import { createTheme, MantineProvider, Popover, Tooltip } from '@mantine/core';
import { type RenderOptions, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/locales/i18n';

// jsdom không tính layout nên floating-ui coi mọi phần tử tham chiếu là đã cuộn khỏi màn hình và Mantine ẩn lớp nổi:
// - Popover (dropdown Select): từ 9.9.1 ẩn thêm bằng `visibility: hidden`, làm option mất accessible name.
// - Tooltip: bị `display: none` ngay khi tính xong vị trí, nên `findByRole('tooltip')` chỉ thấy nếu kịp truy vấn trước
//   đó; máy tải thì trễ và test hỏng ngẫu nhiên.
const testTheme = createTheme({
  components: {
    Popover: Popover.extend({ defaultProps: { hideDetached: false } }),
    Tooltip: Tooltip.extend({ defaultProps: { hideDetached: false } }),
  },
});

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
