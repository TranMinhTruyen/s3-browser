import { Group } from '@mantine/core';
import { Table2 } from 'lucide-react';
import { memo, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import TabStrip from '@/components/tabs/TabStrip';
import ObjectsView from '@/pages/sql/components/objects/ObjectsView';
import SqlTabDetail from '@/pages/sql/components/SqlTabDetail';
import SqlTabLabel from '@/pages/sql/components/SqlTabLabel';
import TableStructureDetail from '@/pages/sql/components/tableStructure/TableStructureDetail';
import { OBJECTS_TAB_ID, useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';

/** Nội dung của tab: cấu trúc bảng với tab TableStructure, editor với tab SQL. */
const TabDetail = memo(function TabDetail({ tabId }: { tabId: string }) {
  // Có giá trị `undefined` sau khi tab đóng cho đến khi dải tab unmount nó.
  const isTable = useSqlTabStore(s => (s.tabList[tabId] ? !!s.tabList[tabId].table : undefined));
  if (isTable === undefined) return null;
  return isTable ? <TableStructureDetail tabId={tabId} /> : <SqlTabDetail tabId={tabId} />;
});

/** Trang tab SQL. Không dùng Activity ở đây vì nó sẽ gỡ effect và làm mất EditorView; SqlTabDetail tự ẩn nội dung. */
function SqlTabPage() {
  const renderLabel = useCallback((tabId: string) => <SqlTabLabel tabId={tabId} />, []);
  const renderDetail = useCallback((tabId: string) => <TabDetail tabId={tabId} />, []);
  const { t } = useTranslation('sqlTab');
  const fixedTab = useMemo(
    () => ({
      id: OBJECTS_TAB_ID,
      label: (
        <Group gap="xs" wrap="nowrap">
          <Table2 size="1rem" style={{ flexShrink: 0 }} />
          {t('objects.title')}
        </Group>
      ),
      render: (active: boolean) => <ObjectsView active={active} />,
    }),
    [t]
  );
  return (
    <TabStrip useTabStore={useSqlTabStore} renderLabel={renderLabel} renderDetail={renderDetail} fixedTab={fixedTab} />
  );
}
export default SqlTabPage;
