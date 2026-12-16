import '@/common/theme/design.css';
import { Box, Center, Group, Image, Stack, Text } from '@mantine/core';
import { Window } from '@wailsio/runtime';
import { type MouseEvent, useCallback } from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import AppToaster from '@/components/layouts/AppToaster';
import WindowControls from '@/components/layouts/window/WindowControls';
import i18n from '@/locales/i18n';
import ErdTabs from '@/pages/erd/components/ErdTabs';
import ErdWorkspace from '@/pages/erd/components/ErdWorkspace';
import classes from '@/pages/erd/ErdApp.module.css';
import { useErdEvents } from '@/pages/erd/hooks/useErdEvents';
import { useErdStore } from '@/pages/erd/stores/erdStore';

/** Khung cửa sổ ERD: thanh tiêu đề kéo được chứa tab và nút cửa sổ, bên dưới là sơ đồ của tab đang chọn. */
function ErdLayout() {
  const { t } = useTranslation('erd');
  const activeTab = useErdStore(s => s.activeTab);

  const onDoubleClickNav = useCallback((e: MouseEvent<HTMLElement>) => {
    if (!(e.target as HTMLElement).closest('button, [role="tab"]')) Window.ToggleMaximise();
  }, []);

  return (
    <Stack h="100%" gap={0}>
      <Group
        component="header"
        className="ds-nav"
        gap="0.75rem"
        wrap="nowrap"
        style={{ '--wails-draggable': 'drag' }}
        onDoubleClick={onDoubleClickNav}
      >
        <Image src="/favicon.ico" alt="" className={classes.logo} />
        <div className={classes.tabs}>
          <Box w="fit-content" maw="100%" style={{ '--wails-draggable': 'no-drag' }}>
            <ErdTabs />
          </Box>
        </div>
        <Box style={{ '--wails-draggable': 'no-drag' }}>
          <WindowControls />
        </Box>
      </Group>

      <Box component="main" flex={1} mih={0} bg="var(--ds-page)">
        {activeTab ? (
          // `key`: mỗi tab có trạng thái sơ đồ riêng; rời tab thì vị trí và mức zoom được lưu vào store.
          <ErdWorkspace key={activeTab} tabId={activeTab} />
        ) : (
          <Center h="100%" p="xl">
            <Text c="var(--ds-muted)" ta="center" maw="30rem">
              {t('erd.noTab')}
            </Text>
          </Center>
        )}
      </Box>
    </Stack>
  );
}

/** Gốc React của cửa sổ ERD (`/?window=erd`): không khôi phục hay ghi tab, không hiện toast cập nhật. */
function ErdApp() {
  useErdEvents();
  return (
    <I18nextProvider i18n={i18n}>
      <ErdLayout />
      <AppToaster />
    </I18nextProvider>
  );
}

export default ErdApp;
