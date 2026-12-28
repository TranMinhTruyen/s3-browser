import { Group } from '@mantine/core';
import { type ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import TruncatedText from '@/components/display/TruncatedText';
import TabFrame from '@/components/tabs/TabFrame';
import { useErdStore } from '@/pages/erd/stores/erdStore';

/** Nhãn một tab sơ đồ: tên schema, tooltip kèm hồ sơ và database. */
function ErdTabLabel({ tabId }: { tabId: string }) {
  const { t } = useTranslation('erd');
  const request = useErdStore(s => s.tabs[tabId]?.request);
  // Tab đang đóng không còn trong store (chọn schema đổi id tab): giữ nhãn cuối để nó không trống lúc thu lại.
  const [shown, setShown] = useState(request);
  if (request && request !== shown) setShown(request);
  const current = request ?? shown;
  if (!current) return null;
  const title = current.schema ? t('erd.title', { schema: current.schema }) : t('erd.newTab');

  return (
    <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
      <TruncatedText alwaysTip label={[title, current.profileName, current.database].filter(Boolean).join(' · ')}>
        {title}
      </TruncatedText>
    </Group>
  );
}

const renderLabel = (tabId: string) => <ErdTabLabel tabId={tabId} />;
const getTabIds = () => useErdStore.getState().order;

/** Dải tab sơ đồ nằm trên nội dung (`children`, mang class `chrome.panel`), giống trang tab S3/SQL. */
function ErdTabs({ children }: { children?: ReactNode }) {
  const order = useErdStore(s => s.order);
  const activeTab = useErdStore(s => s.activeTab);
  const setActiveTab = useErdStore(s => s.setActiveTab);
  const addTab = useErdStore(s => s.addTab);
  const closeTab = useErdStore(s => s.closeTab);
  const moveTab = useErdStore(s => s.moveTab);

  const onChangeTab = useCallback((value: string | null) => value && setActiveTab(value), [setActiveTab]);

  return (
    <TabFrame
      tabIds={order}
      activeTab={activeTab}
      // Khác S3/SQL: đóng được cả tab cuối (cửa sổ hiện hướng dẫn mở sơ đồ).
      closable
      renderLabel={renderLabel}
      getTabIds={getTabIds}
      onChangeTab={onChangeTab}
      addTab={addTab}
      closeTab={closeTab}
      moveTab={moveTab}
    >
      {children}
    </TabFrame>
  );
}

export default ErdTabs;
