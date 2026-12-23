import { CloseButton, Tabs } from '@mantine/core';
import { Plus } from 'lucide-react';
import { type MouseEvent, memo, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import ActionIcon from '@/components/buttons/ActionIcon';
import TruncatedText from '@/components/display/TruncatedText';
import chrome from '@/components/tabs/chromeTab.module.css';
import TabScroller from '@/components/tabs/TabScroller';
import { TAB_HEIGHT, TAB_WIDTH } from '@/components/tabs/tabConst';
import classes from '@/pages/erd/ErdApp.module.css';
import { useErdStore } from '@/pages/erd/stores/erdStore';

/** Một tab sơ đồ: tên schema, tooltip kèm hồ sơ và database, nút đóng. */
const ErdTabItem = memo(function ErdTabItem({ tabId }: { tabId: string }) {
  const { t } = useTranslation('erd');
  const request = useErdStore(s => s.tabs[tabId].request);
  const closeTab = useErdStore(s => s.closeTab);

  const onClickClose = useCallback(
    (e: MouseEvent) => {
      e.stopPropagation();
      closeTab(tabId);
    },
    [closeTab, tabId]
  );

  const title = request.schema ? t('erd.title', { schema: request.schema }) : t('erd.newTab');
  return (
    <Tabs.Tab
      value={tabId}
      className={`${chrome.tab} ${classes.tab}`}
      classNames={{ tabLabel: classes.tabLabel }}
      p="0.5rem"
      h={TAB_HEIGHT}
      miw={TAB_WIDTH}
      maw={TAB_WIDTH}
      rightSection={
        <CloseButton
          component="span"
          role="button"
          aria-label={t('common:tab.close')}
          className={`${chrome.close} ${classes.close}`}
          onClick={onClickClose}
        />
      }
    >
      <TruncatedText alwaysTip label={[title, request.profileName, request.database].filter(Boolean).join(' · ')}>
        {title}
      </TruncatedText>
    </Tabs.Tab>
  );
});

/** Dải tab sơ đồ trên thanh tiêu đề; mỗi hồ sơ + database + schema là một tab; nút + thêm tab trống. */
function ErdTabs() {
  const { t } = useTranslation();
  const order = useErdStore(s => s.order);
  const activeTab = useErdStore(s => s.activeTab);
  const setActiveTab = useErdStore(s => s.setActiveTab);
  const addTab = useErdStore(s => s.addTab);

  // Tab vừa thêm hoặc vừa chọn phải nằm trong vùng thấy được của dải tab.
  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (activeTab)
      scrollerRef.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTab]);

  const onChangeTab = useCallback((value: string | null) => value && setActiveTab(value), [setActiveTab]);

  return (
    <Tabs value={activeTab} onChange={onChangeTab} variant="pills">
      <div className={chrome.strip} style={{ display: 'flex', alignItems: 'center' }}>
        <TabScroller ref={scrollerRef}>
          <Tabs.List
            className={chrome.row}
            style={{ flexWrap: 'nowrap', gap: 'var(--ds-tab-gap)', width: 'max-content' }}
          >
            {order.map(id => (
              <ErdTabItem key={id} tabId={id} />
            ))}
          </Tabs.List>
        </TabScroller>
        <ActionIcon color="blue" ml="var(--ds-tab-gap)" onClick={addTab} tooltip={t('common:tab.add')}>
          <Plus />
        </ActionIcon>
      </div>
    </Tabs>
  );
}

export default ErdTabs;
