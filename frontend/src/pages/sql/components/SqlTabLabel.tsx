import { Group } from '@mantine/core';
import { Table2 } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import StatusDot from '@/components/display/StatusDot';
import TruncatedText from '@/components/display/TruncatedText';
import classes from '@/pages/sql/components/SqlTabLabel.module.css';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { fileNameOf, isTabUnsaved } from '@/pages/sql/utils/sqlFile';

/**
 * Tiêu đề tab: biểu tượng bảng và tên bảng với tab TableStructure; với tab SQL là tên profile đã chọn kèm chấm trạng thái
 * kết nối, hoặc tên mặc định nếu chưa chọn profile. Tab SQL gắn file hiện tên file (tooltip là đường dẫn đầy đủ);
 * tab chưa lưu có chấm tròn sau tên.
 */
function SqlTabLabel({ tabId }: { tabId: string }) {
  const { t } = useTranslation('sqlTab');

  const tableName = useSqlTabStore(s => s.tabList[tabId]?.table?.name);
  const profileId = useSqlTabStore(s => s.tabList[tabId]?.profileId);
  const name = useDbProfileStore(s => (profileId ? s.dbProfiles[profileId]?.name : undefined));
  const isConnected = useDbProfileStore(s => (profileId ? s.dbProfiles[profileId]?.isConnected : undefined));
  const filePath = useSqlTabStore(s => s.tabList[tabId]?.file?.path);
  const unsaved = useSqlTabStore(s => isTabUnsaved(s.tabList[tabId], s.queryByTab[tabId]));

  if (tableName !== undefined) {
    return (
      <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
        <Table2 size="1rem" style={{ flexShrink: 0 }} />
        <TruncatedText>{tableName}</TruncatedText>
      </Group>
    );
  }

  return (
    <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
      {name === undefined ? null : <StatusDot connected={!!isConnected} />}
      {filePath ? (
        <TruncatedText label={filePath} alwaysTip>
          {fileNameOf(filePath)}
        </TruncatedText>
      ) : (
        <TruncatedText>{name ?? t('title.defaultTabName')}</TruncatedText>
      )}
      {unsaved && <span className={classes.unsaved} role="img" aria-label={t('title.unsaved')} />}
    </Group>
  );
}

export default memo(SqlTabLabel);
