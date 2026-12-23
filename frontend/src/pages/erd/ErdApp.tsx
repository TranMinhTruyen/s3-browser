import { Box, Center, Group, Image, Paper, Stack, Text } from '@mantine/core';
import { Window } from '@wailsio/runtime';
import { type MouseEvent, useCallback } from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import AppToaster from '@/components/layouts/AppToaster';
import WindowControls from '@/components/layouts/window/WindowControls';
import chrome from '@/components/tabs/chromeTab.module.css';
import i18n from '@/locales/i18n';
import ErdTabs from '@/pages/erd/components/ErdTabs';
import ErdWorkspace from '@/pages/erd/components/ErdWorkspace';
import classes from '@/pages/erd/ErdApp.module.css';
import { useErdEvents } from '@/pages/erd/hooks/useErdEvents';
import { useErdStore } from '@/pages/erd/stores/erdStore';

/** Khung cửa sổ ERD: thanh tiêu đề như cửa sổ chính, dưới là dải tab liền với sơ đồ của tab đang chọn. */
function ErdLayout() {
  const { t } = useTranslation('erd');
  const activeTab = useErdStore(s => s.activeTab);

  const onDoubleClickNav = useCallback((e: MouseEvent<HTMLElement>) => {
    if (!(e.target as HTMLElement).closest('button')) Window.ToggleMaximise();
  }, []);

  return (
    <Stack h="100%" gap={0}>
      <Group
        component="header"
        className="ds-nav"
        wrap="nowrap"
        style={{ '--wails-draggable': 'drag' }}
        onDoubleClick={onDoubleClickNav}
      >
        <Group gap="xs" wrap="nowrap">
          <Image src="/favicon.ico" alt="" className={classes.logo} />
          <Text fw={600} style={{ whiteSpace: 'nowrap' }}>
            {t('common:appName')} ERD
          </Text>
        </Group>
        <Box ml="auto" style={{ '--wails-draggable': 'no-drag' }}>
          <WindowControls />
        </Box>
      </Group>

      {/* Cùng khung với trang tab S3/SQL (TabStrip). */}
      <Paper withBorder flex={1} mih={0} p="0.25rem" pr="var(--ds-tab-gap)">
        <ErdTabs>
          <Box component="main" className={chrome.panel} flex={1} mih={0}>
            <Paper withBorder h="100%" bg="var(--ds-page)" style={{ overflow: 'hidden' }}>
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
            </Paper>
          </Box>
        </ErdTabs>
      </Paper>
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
