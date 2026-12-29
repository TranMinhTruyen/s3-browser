import { Paper, Tabs } from '@mantine/core';
import { type ReactNode, useCallback, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import chrome from './chromeTab.module.css';
import FixedTab from './FixedTab';
import TabFrame from './TabFrame';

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
  /** Tab không đóng, không kéo, đứng trước các tab của store; phải giữ ổn định tham chiếu. */
  fixedTab?: { id: string; label: ReactNode; render: (active: boolean) => ReactNode };
};

/**
 * Trang tab dùng chung: dải tab có thể đóng, cuộn và kéo sắp xếp, nằm phía trên nội dung chi tiết của từng tab.
 * Nội dung tab được mount ở lần kích hoạt đầu tiên rồi giữ nguyên để bảo toàn state (renderDetail chịu trách nhiệm ẩn tab).
 */
function TabStrip({ useTabStore, renderLabel, renderDetail, fixedTab }: TabStripProps) {
  const activeTab = useTabStore(s => s.activeTab);
  const tabIds = useTabStore(useShallow(s => Object.keys(s.tabList)));

  const addTab = useTabStore(s => s.addTab);
  const closeTab = useTabStore(s => s.closeTab);
  const setActiveTab = useTabStore(s => s.setActiveTab);
  const moveTab = useTabStore(s => s.moveTab);

  const getTabIds = useCallback(() => Object.keys(useTabStore.getState().tabList), [useTabStore]);

  // Các tab từng được kích hoạt: chỉ những tab này mới mount nội dung, sau đó giữ nguyên để bảo toàn state.
  // Cập nhật ngay lúc render (không dùng effect) để khung hình đầu tiên luôn có nội dung; tab đã đóng sẽ bị loại bỏ.
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set());
  if (activeTab && !visited.has(activeTab)) {
    setVisited(new Set([...visited, activeTab].filter(id => id === fixedTab?.id || tabIds.includes(id))));
  }

  return (
    // Thêm viền như S3Navbar để trang tab hiển thị thành một panel riêng.
    <Paper withBorder h="100%" p="0.25rem" pr="var(--ds-tab-gap)">
      <TabFrame
        tabIds={tabIds}
        activeTab={activeTab}
        // Chỉ cho đóng khi có ít nhất hai tab.
        closable={tabIds.length > 1}
        renderLabel={renderLabel}
        getTabIds={getTabIds}
        onChangeTab={setActiveTab}
        addTab={addTab}
        closeTab={closeTab}
        moveTab={moveTab}
        leading={fixedTab && <FixedTab id={fixedTab.id} label={fixedTab.label} />}
      >
        {fixedTab && (
          <Tabs.Panel value={fixedTab.id} className={chrome.panel} style={{ flex: 1, minHeight: 0 }}>
            {visited.has(fixedTab.id) && fixedTab.render(activeTab === fixedTab.id)}
          </Tabs.Panel>
        )}
        {tabIds.map(key => (
          <Tabs.Panel key={key} value={key} className={chrome.panel} style={{ flex: 1, minHeight: 0 }}>
            {visited.has(key) && renderDetail(key, key === activeTab)}
          </Tabs.Panel>
        ))}
      </TabFrame>
    </Paper>
  );
}
export default TabStrip;
