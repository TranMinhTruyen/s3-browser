import { Group, Tabs } from '@mantine/core';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import ActionIcon from '@/components/buttons/ActionIcon';
import chrome from './chromeTab.module.css';
import SortableTabRow from './SortableTabRow';
import { STRIP_STYLE } from './tabConst';

type TabFrameProps = {
  tabIds: string[];
  activeTab: string;
  closable: boolean;
  /** Phải giữ ổn định tham chiếu (các tab được memo phụ thuộc vào giá trị này). */
  renderLabel: (tabId: string) => ReactNode;
  /** Thứ tự tab mới nhất trong store; phải giữ ổn định tham chiếu. */
  getTabIds: () => string[];
  onChangeTab: (tabId: string | null) => void;
  addTab: () => void;
  closeTab: (tabId: string) => void;
  moveTab: (activeId: string, overId: string) => void;
  /** Phần tử đứng trước hàng tab, không cuộn theo. */
  leading?: ReactNode;
  /** Nội dung nằm ngay dưới dải tab, mang class `chrome.panel`. */
  children?: ReactNode;
};

const renderRow = (tabs: ReactNode) => (
  <Group className={chrome.row} gap={0} wrap="nowrap" style={{ alignSelf: 'flex-end' }}>
    {tabs}
  </Group>
);

/** Khung dải tab dùng chung cho trang tab S3, SQL và cửa sổ ERD: hàng tab, nút thêm tab và nội dung phía dưới. */
function TabFrame({
  tabIds,
  activeTab,
  closable,
  renderLabel,
  getTabIds,
  onChangeTab,
  addTab,
  closeTab,
  moveTab,
  leading,
  children,
}: TabFrameProps) {
  const { t } = useTranslation('common');

  return (
    <Tabs
      className={chrome.root}
      variant="outline"
      value={activeTab}
      onChange={onChangeTab}
      keepMountedMode="display-none"
      h="100%"
      style={{ display: 'flex', flexDirection: 'column' }}
    >
      {/* Transparent border var hides the outline variant's list line: the detail below has its own full border. */}
      {/* Bottom padding (not tab margin) spaces the strip so tabs and the + button share one vertical center. */}
      <Tabs.List
        className={chrome.strip}
        pb="var(--ds-tab-gap)"
        style={{ flexWrap: 'nowrap', alignItems: 'center', '--tab-border-color': 'transparent', ...STRIP_STYLE }}
      >
        {leading}
        <SortableTabRow
          tabIds={tabIds}
          activeTab={activeTab}
          closable={closable}
          renderLabel={renderLabel}
          renderRow={renderRow}
          getTabIds={getTabIds}
          onChangeTab={onChangeTab}
          closeTab={closeTab}
          moveTab={moveTab}
        />
        <ActionIcon
          color="blue"
          style={{ flexShrink: 0, marginLeft: 'var(--ds-tab-gap)' }}
          onClick={addTab}
          tooltip={t('tab.add')}
        >
          <Plus />
        </ActionIcon>
      </Tabs.List>
      {children}
    </Tabs>
  );
}
export default TabFrame;
