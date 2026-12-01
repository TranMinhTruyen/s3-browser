import { Group } from '@mantine/core';
import { Play, PlugZap, Square } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import ActionIcon from '@/components/buttons/ActionIcon';
import Combobox from '@/components/inputs/combobox/Combobox';

type SqlTabActionBarProps = {
  isConnected: boolean;
  /** Profile đang kết nối/ngắt kết nối. */
  busy: boolean;
  selectedProfileId: string | null;
  profileOptions: { name: string; value: string }[];
  onChangeSelectProfile: (value: string | null) => void;
  /** Database của profile PostgreSQL; null thì không hiện ô chọn database (SQLite hoặc chưa chọn profile). */
  databaseOptions: { name: string; value: string }[] | null;
  selectedDatabase: string | null;
  onChangeSelectDatabase: (value: string | null) => void;
  onClickConnect: () => void;
  onClickExecute: () => void;
  /** Đang thực thi truy vấn: Execute bị tắt và nút Cancel được hiển thị. */
  running: boolean;
  onClickCancel: () => void;
};

/** Thanh công cụ của tab SQL: chọn hồ sơ và database, kết nối, thực thi và hủy. */
function SqlTabActionBar(props: SqlTabActionBarProps) {
  const {
    isConnected,
    busy,
    selectedProfileId,
    profileOptions,
    onChangeSelectProfile,
    databaseOptions,
    selectedDatabase,
    onChangeSelectDatabase,
    onClickConnect,
    onClickExecute,
    running,
    onClickCancel,
  } = props;
  const { t } = useTranslation('sqlTab');

  return (
    <Group gap="xs" p="0.25rem" style={{ flexShrink: 0 }}>
      <Combobox
        value={selectedProfileId}
        onChange={onChangeSelectProfile}
        data={profileOptions}
        searchPlaceholder={t('search.placeholderProfile')}
        emptyText={t('search.emptyProfile')}
        style={{ width: '12.5rem' }}
      />

      {databaseOptions && (
        <Combobox
          value={selectedDatabase}
          onChange={onChangeSelectDatabase}
          data={databaseOptions}
          searchPlaceholder={t('search.placeholderDatabase')}
          emptyText={t('search.emptyDatabase')}
          style={{ width: '10rem' }}
        />
      )}

      <ActionIcon
        onClick={onClickConnect}
        tooltip={t('tooltip.connect')}
        loading={busy && !isConnected}
        disabled={isConnected || !selectedProfileId || busy}
      >
        <PlugZap />
      </ActionIcon>

      {/* Running only needs a chosen profile, not a connection. */}
      <ActionIcon
        onClick={onClickExecute}
        tooltip={t('tooltip.execute')}
        disabled={!selectedProfileId || running || busy}
      >
        <Play />
      </ActionIcon>

      {running && (
        <ActionIcon onClick={onClickCancel} tooltip={t('tooltip.cancel')} color="var(--mantine-color-red-6)">
          <Square />
        </ActionIcon>
      )}
    </Group>
  );
}
export default memo(SqlTabActionBar);
