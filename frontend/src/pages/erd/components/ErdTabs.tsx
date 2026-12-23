import { Group, Tabs } from '@mantine/core';
import { Plus } from 'lucide-react';
import { type ReactNode, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import ActionIcon from '@/components/buttons/ActionIcon';
import TruncatedText from '@/components/display/TruncatedText';
import chrome from '@/components/tabs/chromeTab.module.css';
import SortableTabRow from '@/components/tabs/SortableTabRow';
import { STRIP_STYLE } from '@/components/tabs/tabConst';
import classes from '@/pages/erd/ErdApp.module.css';
import { useErdStore } from '@/pages/erd/stores/erdStore';

/** Nhãn một tab sơ đồ: tên schema, tooltip kèm hồ sơ và database. */
function ErdTabLabel({ tabId }: { tabId: string }) {
  const { t } = useTranslation('erd');
  // Tab đang kéo hoặc đang đóng có thể không còn trong store (chọn schema đổi id tab).
  const request = useErdStore(s => s.tabs[tabId]?.request);
  if (!request) return null;
  const title = request.schema ? t('erd.title', { schema: request.schema }) : t('erd.newTab');

  return (
    <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
      <TruncatedText alwaysTip label={[title, request.profileName, request.database].filter(Boolean).join(' · ')}>
        {title}
      </TruncatedText>
    </Group>
  );
}

const renderLabel = (tabId: string) => <ErdTabLabel tabId={tabId} />;
const getTabIds = () => useErdStore.getState().order;

/** Dải tab sơ đồ nằm trên nội dung (`children`, mang class `chrome.panel`), giống trang tab S3/SQL. */
function ErdTabs({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const order = useErdStore(s => s.order);
  const activeTab = useErdStore(s => s.activeTab);
  const setActiveTab = useErdStore(s => s.setActiveTab);
  const addTab = useErdStore(s => s.addTab);
  const closeTab = useErdStore(s => s.closeTab);
  const moveTab = useErdStore(s => s.moveTab);

  const onChangeTab = useCallback((value: string | null) => value && setActiveTab(value), [setActiveTab]);
  const renderRow = useCallback(
    (tabs: ReactNode) => (
      <Tabs.List className={chrome.row} style={{ flexWrap: 'nowrap', gap: 0, '--tab-border-color': 'transparent' }}>
        {tabs}
      </Tabs.List>
    ),
    []
  );

  return (
    <Tabs
      className={chrome.root}
      variant="outline"
      value={activeTab}
      onChange={onChangeTab}
      h="100%"
      style={{ display: 'flex', flexDirection: 'column' }}
    >
      <Group
        className={`${chrome.strip} ${classes.strip}`}
        gap={0}
        wrap="nowrap"
        pb="var(--ds-tab-gap)"
        style={STRIP_STYLE}
      >
        <SortableTabRow
          tabIds={order}
          activeTab={activeTab}
          // Khác S3/SQL: đóng được cả tab cuối (cửa sổ hiện hướng dẫn mở sơ đồ).
          closable
          renderLabel={renderLabel}
          renderRow={renderRow}
          getTabIds={getTabIds}
          closeTab={closeTab}
          moveTab={moveTab}
        />
        <ActionIcon
          color="blue"
          style={{ flexShrink: 0, marginLeft: 'var(--ds-tab-gap)' }}
          onClick={addTab}
          tooltip={t('common:tab.add')}
        >
          <Plus />
        </ActionIcon>
      </Group>
      {children}
    </Tabs>
  );
}

export default ErdTabs;
