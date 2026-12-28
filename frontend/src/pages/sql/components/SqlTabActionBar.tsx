import { Box, Divider, Group, Menu } from '@mantine/core';
import { Check, ChevronDown, FolderOpen, Play, PlugZap, Save, Square } from 'lucide-react';
import { type MouseEvent, memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import ActionIcon from '@/components/buttons/ActionIcon';
import Button from '@/components/buttons/Button';
import Combobox from '@/components/inputs/combobox/Combobox';
import EditorFontSizeInput from '@/pages/sql/components/EditorFontSizeInput';
import { REOPEN_ENCODINGS } from '@/pages/sql/utils/sqlFile';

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
  /** Đã bấm Cancel, đang chờ server dừng. */
  canceling?: boolean;
  onClickCancel: () => void;
  /** Encoding của file gắn với tab; null là tab nháp (menu chỉ có "Lưu với encoding"). */
  fileEncoding: string | null;
  /** File gắn với tab có BOM. */
  fileBom: boolean;
  onClickOpen: () => Promise<void>;
  onClickSave: () => Promise<boolean>;
  onClickSaveAs: () => Promise<boolean>;
  /** Mở lại file với encoding đã chọn. */
  onSelectEncoding: (encoding: string) => void;
  /** Lưu nội dung đang thấy với encoding đã chọn. */
  onSaveWithEncoding: (encoding: string) => void;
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
    canceling,
    onClickCancel,
    fileEncoding,
    fileBom,
    onClickOpen,
    onClickSave,
    onClickSaveAs,
    onSelectEncoding,
    onSaveWithEncoding,
  } = props;
  const { t } = useTranslation('sqlTab');

  const onClickSaveAsItem = useCallback(() => void onClickSaveAs(), [onClickSaveAs]);
  const onClickEncodingItem = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      const { encoding, action } = e.currentTarget.dataset;
      if (!encoding) return;
      if (action === 'save') onSaveWithEncoding(encoding);
      else onSelectEncoding(encoding);
    },
    [onSelectEncoding, onSaveWithEncoding]
  );

  // Encoding hiện tại không thuộc danh sách thì thêm ở cuối.
  const encodings: readonly string[] =
    fileEncoding && !(REOPEN_ENCODINGS as readonly string[]).includes(fileEncoding)
      ? [...REOPEN_ENCODINGS, fileEncoding]
      : REOPEN_ENCODINGS;
  const encodingLabel =
    fileEncoding === null ? 'UTF-8' : fileBom ? t('encoding.withBom', { encoding: fileEncoding }) : fileEncoding;

  return (
    <Group gap="xs" p="0.25rem" wrap="nowrap" style={{ flexShrink: 0 }}>
      <ActionIcon color="blue" onClick={onClickOpen} tooltip={t('tooltip.openFile')}>
        <FolderOpen />
      </ActionIcon>

      <ActionIcon color="green" onClick={onClickSave} tooltip={t('tooltip.saveFile')}>
        <Save />
      </ActionIcon>

      <Menu position="bottom-start" withinPortal>
        <Menu.Target>
          <ActionIcon color="green" tooltip={t('tooltip.saveMenu')}>
            <ChevronDown />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item onClick={onClickSaveAsItem}>{t('menu.saveAs')}</Menu.Item>
        </Menu.Dropdown>
      </Menu>

      <Divider orientation="vertical" />

      <Combobox
        value={selectedProfileId}
        onChange={onChangeSelectProfile}
        data={profileOptions}
        searchPlaceholder={t('search.placeholderProfile')}
        emptyText={t('search.emptyProfile')}
        style={{ width: '12.5rem', minWidth: '7rem', flexShrink: 1 }}
      />

      {databaseOptions && (
        <Combobox
          value={selectedDatabase}
          onChange={onChangeSelectDatabase}
          data={databaseOptions}
          searchPlaceholder={t('search.placeholderDatabase')}
          emptyText={t('search.emptyDatabase')}
          disabled={!isConnected}
          style={{ width: '10rem', minWidth: '7rem', flexShrink: 1 }}
        />
      )}

      <ActionIcon
        color="blue"
        onClick={onClickConnect}
        tooltip={t('tooltip.connect')}
        loading={busy && !isConnected}
        disabled={isConnected || !selectedProfileId || busy}
      >
        <PlugZap />
      </ActionIcon>

      <ActionIcon
        color="green"
        onClick={onClickExecute}
        tooltip={t('tooltip.execute')}
        disabled={!isConnected || running || busy}
      >
        <Play />
      </ActionIcon>

      {running && (
        <ActionIcon
          onClick={onClickCancel}
          tooltip={canceling ? t('tooltip.canceling') : t('tooltip.cancel')}
          loading={canceling}
          color="red"
        >
          <Square />
        </ActionIcon>
      )}

      <Menu position="bottom-start" withinPortal>
        <Menu.Target>
          <Button
            h="2.125rem"
            px="0.625rem"
            style={{ flexShrink: 0 }}
            aria-label={t('encoding.ariaLabel', { encoding: encodingLabel })}
          >
            {encodingLabel}
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          {/* Tab nháp chưa có file để đọc lại nên chỉ có "Lưu với encoding". */}
          {fileEncoding !== null && (
            <>
              <Menu.Label>{t('encoding.reopenWith')}</Menu.Label>
              {encodings.map(encoding => (
                <Menu.Item
                  key={encoding}
                  data-action="reopen"
                  data-encoding={encoding}
                  leftSection={encoding === fileEncoding ? <Check size="1rem" /> : <Box w="1rem" />}
                  onClick={onClickEncodingItem}
                >
                  {encoding}
                </Menu.Item>
              ))}
              <Menu.Divider />
            </>
          )}
          <Menu.Label>{t('encoding.saveWith')}</Menu.Label>
          {encodings.map(encoding => (
            <Menu.Item
              key={encoding}
              data-action="save"
              data-encoding={encoding}
              leftSection={<Box w="1rem" />}
              onClick={onClickEncodingItem}
            >
              {encoding}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>

      <EditorFontSizeInput />
    </Group>
  );
}
export default memo(SqlTabActionBar);
