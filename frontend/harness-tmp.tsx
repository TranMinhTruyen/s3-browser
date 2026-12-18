// @ts-nocheck

import NiceModal from '@ebay/nice-modal-react';
import { MantineProvider } from '@mantine/core';
import { LucideProvider } from 'lucide-react';
import { createRoot } from 'react-dom/client';
import './src/style.css';
import '@mantine/core/styles.css';
import { useSettingStore } from '@/common/stores/settingStore';
import { appTheme } from '@/common/theme/appTheme';
import { settingColorSchemeManager } from '@/common/utils/settingUtils';
import AppToaster from '@/components/layouts/AppToaster';
import MotionProvider from '@/components/providers/MotionProvider';
import '@/common/theme/design.css';
import { Button, Modal } from '@mantine/core';
import { TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { createMantineModal } from '@/common/utils/modalUtils';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import DateTimePickerModal from '@/components/modals/dateTimePicker/DateTimePickerModal';
import ModalHeader from '@/components/modals/header/ModalHeader';
import SettingModal from '@/components/modals/setting/SettingModal';
import UnsavedSettingModal from '@/components/modals/setting/UnsavedSettingModal';
import CreateForeignKeyModal from '@/pages/erd/modals/CreateForeignKeyModal';
import BucketPolicyModal from '@/pages/s3/modals/bucket/BucketPolicyModal';
import CreateBucketModal from '@/pages/s3/modals/bucket/CreateBucketModal';
import DeleteBucketModal from '@/pages/s3/modals/bucket/DeleteBucketModal';
import ConnectModal from '@/pages/s3/modals/connect/ConnectModal';
import MfaCodeModal from '@/pages/s3/modals/connect/MfaCodeModal';
import DeleteConfirmModal from '@/pages/s3/modals/delete/DeleteConfirmModal';
import DeleteResultModal from '@/pages/s3/modals/delete/DeleteResultModal';
import HistoryModal from '@/pages/s3/modals/history/HistoryModal';
import ExportProfileModal from '@/pages/s3/modals/profile/ExportProfileModal';
import ImportPasswordModal from '@/pages/s3/modals/profile/ImportPasswordModal';
import UploadLimitModal from '@/pages/s3/modals/upload/UploadLimitModal';
import UploadPickerModal from '@/pages/s3/modals/upload/UploadPickerModal';
import DbProfileModal from '@/pages/sql/modals/dbProfile/DbProfileModal';
import SqlFileChoiceModal from '@/pages/sql/modals/fileChoice/SqlFileChoiceModal';

await useSettingStore.getState().load();

const file = i => ({
  key: `dir/file${i}.bin`,
  path: `C:/x/file${i}.bin`,
  relKey: `dir/file${i}.bin`,
  size: 1024 * (i + 1),
  isLarge: i % 7 === 0,
  name: `file${i}.bin`,
});
const group = { name: 'dir', files: Array.from({ length: 30 }, (_, i) => file(i)), totalFiles: 30, largeCount: 5 };
const long = 'x'.repeat(200);
const realFetch = window.fetch.bind(window);
window.fetch = async (url, init) => {
  const body = typeof init?.body === 'string' ? init.body : '';
  if (body.includes('GetBucketDeleteInfo'))
    return new Response(
      JSON.stringify({ result: true, body: { empty: false, versioning: 'Enabled', objectLock: false } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  return realFetch(url, init);
};
const profile = { id: 'p1', name: 'prof', savedSecrets: [] };
const LongTitle = createMantineModal(props => {
  const { mantine, title } = props;
  return (
    <Modal.Root {...mantine.props} size="25rem" centered>
      <Modal.Overlay />
      <Modal.Content>
        <ModalHeader title={title} icon={<TriangleAlert />} onClose={mantine.props.onClose} />
        <Modal.Body>body</Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
});
const shows = {
  confirmInfo: () => ConfirmModal.show({ type: 'info', confirmCode: 'x', params: {} }),
  confirmWarn: () => ConfirmModal.show({ type: 'warning', confirmCode: 'x', params: {} }),
  dateTime: () =>
    DateTimePickerModal.show({
      target: { kind: 'datetime', sep: ' ', tail: '', utc: false },
      text: '2026-01-02 03:04:05',
    }),
  setting: () => SettingModal.show(),
  unsaved: () => UnsavedSettingModal.show(),
  fk: () =>
    CreateForeignKeyModal.show({
      request: { provider: 'postgres', profileId: 'p', profileName: 'p', database: 'd', schema: 'public' },
      existingNames: [],
      source: { schema: 'public', table: 'a', column: 'x' },
      target: { schema: 'public', table: 'b', column: 'y' },
    }),
  bucketPolicy: () => BucketPolicyModal.show({ connectionId: 'c', bucket: 'my-bucket' }),
  createBucket: () => CreateBucketModal.show({ connectionId: 'c', withRegion: true }),
  deleteBucket: () => DeleteBucketModal.show({ connectionId: 'c', bucket: 'my-bucket' }),
  connect: () => ConnectModal.show({ mode: 'createProfile' }),
  mfa: () => MfaCodeModal.show({ connectionId: 'c', profileName: 'p' }),
  deleteConfirm: () => DeleteConfirmModal.show({ files: [file(1), file(2), file(3)] }),
  deleteResult: () =>
    DeleteResultModal.show({
      deleted: 2,
      failed: 1,
      deletedKeys: ['a', 'b'],
      failures: [{ key: 'c', error: 'denied' }],
    }),
  history: () => HistoryModal.show(),
  export: () => ExportProfileModal.show({ profile }),
  import: () => ImportPasswordModal.show({ path: 'C:/x.json', name: 'x.json' }),
  uploadLimit: () =>
    UploadLimitModal.show({ groups: [group], maxFilesPerFolder: 10, largeFileSize: 1000000, largeFileMaxCount: 3 }),
  uploadPicker: () => UploadPickerModal.show({ tabId: 't', connectionId: 'c', bucket: 'my-bucket' }),
  dbProfile: () => DbProfileModal.show({ mode: 'profile' }),
  dbConnect: () => DbProfileModal.show({ mode: 'connect' }),
  fileChoice: () =>
    SqlFileChoiceModal.show({ message: 'Message', primaryLabel: 'Primary', secondaryLabel: 'Secondary' }),
  longTitle: () => LongTitle.show({ title: long }),
};
window.__shows = shows;
window.__toast = () => {
  toast.success('Success toast');
  toast.error('Error toast');
  toast('Plain toast');
};

createRoot(document.getElementById('root')).render(
  <MantineProvider theme={appTheme} colorSchemeManager={settingColorSchemeManager}>
    <LucideProvider size={'1.5rem'}>
      <NiceModal.Provider>
        <MotionProvider>
          <AppToaster />
          <Button onClick={() => {}}>harness</Button>
        </MotionProvider>
      </NiceModal.Provider>
    </LucideProvider>
  </MantineProvider>
);
