import { useEffect, useLayoutEffect } from 'react';
import { I18nextProvider } from 'react-i18next';
import { useSettingBroadcast } from '@/common/hooks/useSettingBroadcast';
import AppToaster from '@/components/layouts/AppToaster';
import AppUpdateToast from '@/components/layouts/AppUpdateToast';
import MainLayout from '@/components/layouts/MainLayout';
import i18n from '@/locales/i18n';
import { useCredentialExpiring } from '@/pages/s3/hooks/useCredentialExpiring';
import { useTabPersistence } from '@/pages/s3/hooks/useTabPersistence';
import { useMasterDataStore } from '@/pages/s3/stores/masterDataStore';
import { useProfileStore } from '@/pages/s3/stores/profileStore';
import { normalizeTabProfilesFromDisk } from '@/pages/s3/utils/tabPersistence';

function App() {
  const loadAll = useMasterDataStore(m => m.loadAll);
  const reset = useMasterDataStore(m => m.reset);
  const resetProfiles = useProfileStore(s => s.reset);

  useTabPersistence();
  useCredentialExpiring();
  useSettingBroadcast();

  useLayoutEffect(() => {
    loadAll();
    return () => {
      reset();
    };
  }, [loadAll, reset]);

  // Profile chỉ tải một lần tại đây. IPC chạy bất đồng bộ nên toast lỗi tải luôn xuất hiện sau khi mọi effect
  // (kể cả effect của Toaster) đã mount. Trong StrictMode, cleanup reset sẽ loại bỏ lượt tải đầu tiên.
  useEffect(() => {
    void normalizeTabProfilesFromDisk();
    return () => {
      resetProfiles();
    };
  }, [resetProfiles]);

  return (
    <I18nextProvider i18n={i18n}>
      <MainLayout />
      <AppToaster />
      <AppUpdateToast />
    </I18nextProvider>
  );
}
export default App;
