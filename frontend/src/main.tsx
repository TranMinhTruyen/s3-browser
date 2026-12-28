import { MantineProvider } from '@mantine/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './style.css';
import '@mantine/core/styles.css';
import NiceModal from '@ebay/nice-modal-react';
import { LucideProvider } from 'lucide-react';
import { useSettingStore } from '@/common/stores/settingStore';
import { appTheme } from '@/common/theme/appTheme';
import { settingColorSchemeManager } from '@/common/utils/settingUtils';
import MotionProvider from '@/components/providers/MotionProvider';
import { loadStartupData } from '@/pages/s3/utils/startup';
import '@/common/theme/design.css';

// Cửa sổ ERD mở cùng bundle với `/?window=erd`. Trang này chỉ cần settings: không khôi phục tab để không ghi đè tabs.json.
const isErd = new URLSearchParams(window.location.search).get('window') === 'erd';

// Settings và tab đã sẵn sàng trước lần render đầu; sau đó App tải profile và xóa các profile đã bị xóa.
const [{ default: Root }] = await Promise.all(
  isErd ? [import('@/pages/erd/ErdApp'), useSettingStore.getState().load()] : [import('./App'), loadStartupData()]
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={appTheme} colorSchemeManager={settingColorSchemeManager}>
      {/* Icons without their own size follow the root font-size; NiceModal renders outside <App>, so it wraps both. */}
      {/* lucide types `size` as number but passes it straight to the SVG width/height, so a rem string works. */}
      <LucideProvider size={'1.5rem' as unknown as number}>
        <NiceModal.Provider>
          <MotionProvider>
            <Root />
          </MotionProvider>
        </NiceModal.Provider>
      </LucideProvider>
    </MantineProvider>
  </StrictMode>
);
