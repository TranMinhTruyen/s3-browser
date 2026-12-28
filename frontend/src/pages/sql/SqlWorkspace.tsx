import { Center, Loader, Splitter } from '@mantine/core';
import * as AppEvents from '@wails/events';
import { Events } from '@wailsio/runtime';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useNavbarSplit } from '@/common/utils/navbarSize';
import { useSqlTabPersistence } from '@/pages/sql/hooks/useSqlTabPersistence';
import SqlNavbar from '@/pages/sql/navbar/SqlNavbar';
import SqlTabPage from '@/pages/sql/SqlTabPage';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlHintStore } from '@/pages/sql/stores/sqlHintStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { normalizeSqlTabProfiles, restoreSqlTabsFromDisk, saveSqlTabState } from '@/pages/sql/utils/sqlTabPersistence';

/**
 * Nội dung chế độ SQL: thanh điều hướng (profile) và trang tab, dùng cùng tỷ lệ chia và padding như chế độ S3.
 * Tải các profile database đã lưu khi mount.
 */
function SqlWorkspace() {
  const loadDbProfiles = useDbProfileStore(s => s.loadDbProfiles);
  const { t } = useTranslation('sqlTab');
  const [tabsReady, setTabsReady] = useState(false);

  useSqlTabPersistence(tabsReady);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [profilesLoaded, tabsLoaded] = await Promise.all([loadDbProfiles(), restoreSqlTabsFromDisk()]);
      if (cancelled) return;
      if (
        profilesLoaded &&
        normalizeSqlTabProfiles(Object.keys(useDbProfileStore.getState().dbProfiles)) &&
        tabsLoaded
      ) {
        void saveSqlTabState(useSqlTabStore.getState().serializeTabs());
      }
      if (tabsLoaded) void useSqlTabStore.getState().checkMissingFiles();
      setTabsReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadDbProfiles]);

  // Thả file query lên cửa sổ ở chế độ SQL: mở mỗi file trong một tab. Đăng ký sau khi workspace đã khôi phục.
  useEffect(() => {
    if (!tabsReady) return;
    return Events.On('db:sql-files-dropped', e => {
      const { paths, skipped } = e.data;
      if (skipped > 0) toast.warning(t('toast.skippedFiles', { count: skipped }));
      if (paths.length > 0) void useSqlTabStore.getState().openFiles(paths);
    });
  }, [tabsReady, t]);

  // Event từ cửa sổ ERD: mở cấu trúc bảng, bỏ gợi ý cũ sau khi tạo khoá ngoại, hiện database vừa mở trên cây.
  useEffect(() => {
    if (!tabsReady) return;
    const unsubscribes = [
      Events.On(AppEvents.DbOpenTable, e => {
        const { profileId, database, schema, table } = e.data;
        useSqlTabStore.getState().openTableTab(profileId, database || null, schema, table);
      }),
      Events.On(AppEvents.DbSchemaChanged, e => {
        useSqlHintStore.getState().invalidateHints(e.data.profileId, e.data.database || null);
      }),
      // Database do chính cửa sổ này mở đã có trên cây nên openDatabase không làm gì.
      Events.On(AppEvents.DbConnectionChanged, e => {
        const { profileId, database, connected } = e.data;
        if (connected && database) void useDbTreeStore.getState().openDatabase(profileId, database, false);
      }),
    ];
    return () => unsubscribes.forEach(unsubscribe => unsubscribe());
  }, [tabsReady]);

  const navbar = useNavbarSplit();

  return (
    <Splitter {...navbar.splitter} h="100%" lineSize={1} withHandle={false} classNames={{ handle: 'ds-split' }}>
      {/* miw: trên cửa sổ hẹp, 18% không đủ cho thẻ profile và cây. */}
      <Splitter.Pane {...navbar.pane} miw="15rem" p="0.25rem">
        <SqlNavbar />
      </Splitter.Pane>
      <Splitter.Pane defaultSize={82} min="50%" p="0.25rem">
        {tabsReady ? (
          <SqlTabPage />
        ) : (
          <Center h="100%">
            <Loader />
          </Center>
        )}
      </Splitter.Pane>
    </Splitter>
  );
}

export default SqlWorkspace;
