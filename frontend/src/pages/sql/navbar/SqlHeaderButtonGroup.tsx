import { Group, Stack } from '@mantine/core';
import { ChooseDbImportFile, ImportDbProfile } from '@wails/S3Browser/internal/handlers/dbhandler';
import type { DbProfileOutput, ImportProfileInput } from '@wails/S3Browser/models';
import { FileUp, ListPlus, PlugZap, RefreshCw } from 'lucide-react';
import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { callIPC } from '@/common/utils/ipcUtils';
import ActionIcon from '@/components/buttons/ActionIcon';
import { showImportPasswordModal } from '@/components/modals/lazyModals';
import DbProfileModal from '@/pages/sql/modals/dbProfile/DbProfileModal';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';

/** Nhóm nút phía trên thanh điều hướng SQL (kết nối, tạo mới, nhập từ file, làm mới). */
function SqlHeaderButtonGroup() {
  const { t } = useTranslation('sqlNavbar');
  const loadDbProfiles = useDbProfileStore(s => s.loadDbProfiles);
  const addImported = useDbProfileStore(s => s.addImported);
  const importing = useRef(false);

  const onClickConnect = useCallback(() => {
    void DbProfileModal.show({ mode: 'connect' });
  }, []);

  const onClickCreateProfile = useCallback(() => {
    void DbProfileModal.show();
  }, []);

  const onImport = useCallback(
    (input: ImportProfileInput, signal?: AbortSignal) => callIPC(ImportDbProfile, [input], { signal }),
    []
  );

  const addIfImported = useCallback(
    (profile: DbProfileOutput | null | undefined) => {
      if (profile) addImported(profile);
    },
    [addImported]
  );

  // Chọn file hồ sơ và thêm vào danh sách như một hồ sơ mới; không kết nối.
  const importFromFile = useCallback(async () => {
    const file = await callIPC(ChooseDbImportFile, []);
    if (!file?.path) return;
    const profile = file.encrypted
      ? await showImportPasswordModal({ path: file.path, name: file.name, onImport })
      : await callIPC(ImportDbProfile, [{ path: file.path, password: '' }]);
    addIfImported(profile);
  }, [onImport, addIfImported]);

  const releaseImporting = useCallback(() => {
    importing.current = false;
  }, []);

  const onClickImportProfile = useCallback(async () => {
    if (importing.current) return;
    importing.current = true;
    await importFromFile().finally(releaseImporting);
  }, [importFromFile, releaseImporting]);

  const onClickRefresh = useCallback(async () => {
    await loadDbProfiles();
  }, [loadDbProfiles]);

  return (
    <Stack p="0.25rem">
      <Group gap="xs">
        <ActionIcon color="blue" onClick={onClickConnect} tooltip={t('tooltip.connect')}>
          <PlugZap />
        </ActionIcon>

        <ActionIcon color="blue" onClick={onClickCreateProfile} tooltip={t('tooltip.createProfile')}>
          <ListPlus />
        </ActionIcon>

        <ActionIcon color="blue" onClick={onClickImportProfile} tooltip={t('tooltip.importProfile')}>
          <FileUp />
        </ActionIcon>

        <ActionIcon color="blue" onClick={onClickRefresh} tooltip={t('tooltip.refresh')} ml="auto">
          <RefreshCw />
        </ActionIcon>
      </Group>
    </Stack>
  );
}
export default SqlHeaderButtonGroup;
