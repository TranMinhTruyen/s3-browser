import { Group, Paper, Tabs } from '@mantine/core';
import { Plus } from 'lucide-react';
import { type ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import ActionIcon from '@/components/buttons/ActionIcon';
import chrome from './chromeTab.module.css';
import SortableTabRow from './SortableTabRow';
import { STRIP_STYLE } from './tabConst';

/** Cấu trúc tối thiểu của store tab (workspace S3 và SQL); dải tab không cần biết kiểu giá trị trong `tabList`. */
type TabStoreState = {
  activeTab: string;
  tabList: Record<string, unknown>;
  addTab: () => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string | null) => void;
  moveTab: (activeId: string, overId: string) => void;
};

type TabStripProps = {
  useTabStore: {
    <T>(selector: (state: TabStoreState) => T): T;
    getState: () => TabStoreState;
  };
  /** Phải giữ ổn định tham chiếu (các tab được memo phụ thuộc vào giá trị này). */
  renderLabel: (tabId: string) => ReactNode;
  /** Nội dung tab từng được kích hoạt; nơi gọi quyết định cách ẩn khi `active` là false. */
  renderDetail: (tabId: string, active: boolean) => ReactNode;
};

/**
 * Trang tab dùng chung: dải tab có thể đóng, cuộn và kéo sắp xếp, nằm phía trên nội dung chi tiết của từng tab.
 * Nội dung tab được mount ở lần kích hoạt đầu tiên rồi giữ nguyên để bảo toàn state (renderDetail chịu trách nhiệm ẩn tab).
 */
function TabStrip({ useTabStore, renderLabel, renderDetail }: TabStripProps) {
  const { t } = useTranslation('common');

  const activeTab = useTabStore(s => s.activeTab);
  const tabIds = useTabStore(useShallow(s => Object.keys(s.tabList)));

  const addTab = useTabStore(s => s.addTab);
  const closeTab = useTabStore(s => s.closeTab);
  const setActiveTab = useTabStore(s => s.setActiveTab);
  const moveTab = useTabStore(s => s.moveTab);

  const getTabIds = useCallback(() => Object.keys(useTabStore.getState().tabList), [useTabStore]);
  const renderRow = useCallback(
    (tabs: ReactNode) => (
      <Group className={chrome.row} gap={0} wrap="nowrap" style={{ alignSelf: 'flex-end' }}>
        {tabs}
      </Group>
    ),
    []
  );

  // Các tab từng được kích hoạt: chỉ những tab này mới mount nội dung, sau đó giữ nguyên để bảo toàn state.
  // Cập nhật ngay lúc render (không dùng effect) để khung hình đầu tiên luôn có nội dung; tab đã đóng sẽ bị loại bỏ.
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set());
  if (activeTab && !visited.has(activeTab)) {
    setVisited(new Set([...visited, activeTab].filter(id => tabIds.includes(id))));
  }

  return (
    // Thêm viền như S3Navbar để trang tab hiển thị thành một panel riêng.
    <Paper withBorder h="100%" p="0.25rem" pr="var(--ds-tab-gap)">
      <Tabs
        className={chrome.root}
        variant="outline"
        value={activeTab}
        onChange={setActiveTab}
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
          <SortableTabRow
            tabIds={tabIds}
            activeTab={activeTab}
            // Chỉ cho đóng khi có ít nhất hai tab.
            closable={tabIds.length > 1}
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
            tooltip={t('tab.add')}
          >
            <Plus />
          </ActionIcon>
        </Tabs.List>

        {tabIds.map(key => (
          <Tabs.Panel key={key} value={key} className={chrome.panel} style={{ flex: 1, minHeight: 0 }}>
            {visited.has(key) && renderDetail(key, key === activeTab)}
          </Tabs.Panel>
        ))}
      </Tabs>
    </Paper>
  );
}
export default TabStrip;
