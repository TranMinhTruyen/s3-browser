import type { CSSProperties } from 'react';
import { Toaster } from 'sonner';

// Sonner đặt kích thước toast theo px: chiều rộng, padding và chữ co giãn theo cỡ giao diện (mặc định 356px / 16px / 13px).
const TOASTER_STYLE = { '--width': '22.25rem' } as CSSProperties;
const TOAST_OPTIONS = {
  style: {
    fontSize: 'var(--mantine-font-size-sm)',
    padding: '1rem',
    borderRadius: 'var(--mantine-radius-md)',
    border: '1px solid var(--ds-hairline)',
    boxShadow: 'none',
  },
};

/** Toaster dùng chung cho cửa sổ chính và cửa sổ ERD. */
function AppToaster() {
  return (
    <Toaster
      position={'top-center'}
      richColors={true}
      closeButton={true}
      duration={5000}
      style={TOASTER_STYLE}
      toastOptions={TOAST_OPTIONS}
    />
  );
}

export default AppToaster;
