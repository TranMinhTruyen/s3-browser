import { Group, Loader } from '@mantine/core';
import type { ErdRequest } from '@wails/S3Browser/models';
import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import Combobox from '@/components/inputs/combobox/Combobox';
import classes from '@/pages/erd/ErdApp.module.css';
import { hasSchemas, useErdStore } from '@/pages/erd/stores/erdStore';

/** Lựa chọn từ danh sách tên, luôn có tên đang chọn (danh sách có thể chưa nạp hoặc đã mất tên đó). */
const toOptions = (names: string[], current: string) =>
  (current && !names.includes(current) ? [current, ...names] : names).map(name => ({ name, value: name }));

const PICKER_PROPS = {
  clearable: false,
  style: { flex: '0 1 11rem', minWidth: 0 },
  inputClassNames: { input: classes.picker },
};

// Tên hồ sơ thường dài hơn tên database và schema.
const PROFILE_STYLE = { flex: '0 1 12.5rem', minWidth: 0 };

/** Các ô chọn hồ sơ, database và schema của tab; đổi ô nào thì tab chuyển ngay sang sơ đồ tương ứng. */
function ErdPickers({ tabId }: { tabId: string }) {
  const { t } = useTranslation('erd');
  // Đang chọn dở thì các ô hiện đích mới, sơ đồ bên dưới vẫn là sơ đồ cũ.
  const target = useErdStore(s => s.tabs[tabId].pick ?? s.tabs[tabId].request);
  const schemas = useErdStore(s => s.tabs[tabId].schemas);
  const { picking, connected } = useErdStore(
    useShallow(s => ({ picking: s.tabs[tabId].pick !== null, connected: s.tabs[tabId].connected }))
  );
  const profiles = useErdStore(s => s.profiles);
  const databases = useErdStore(s => s.databases[target.profileId]);
  const pickTarget = useErdStore(s => s.pickTarget);
  const loadDatabases = useErdStore(s => s.loadDatabases);
  const loadSchemaNames = useErdStore(s => s.loadSchemaNames);

  const { profileId, profileName, provider, database, schema } = target;
  const isMultiDatabase = provider !== '' && provider !== 'sqlite';
  const isProfileConnected = profiles.some(p => p.id === profileId);

  useEffect(() => {
    if (isMultiDatabase && isProfileConnected) void loadDatabases(profileId);
  }, [isMultiDatabase, isProfileConnected, profileId, loadDatabases]);

  // Tab mở từ cửa sổ chính chưa có danh sách schema; tab đổi database tại đây đã nạp sẵn.
  useEffect(() => {
    // Khi loadDatabases cũng chạy thì chỉ nó báo lỗi kết nối.
    if (!schemas && connected) void loadSchemaNames(tabId, !(isMultiDatabase && isProfileConnected));
  }, [schemas, connected, tabId, loadSchemaNames, isMultiDatabase, isProfileConnected]);

  const profileOptions = useMemo(() => {
    const options = profiles.map(p => ({ name: p.name, value: p.id }));
    // Hồ sơ của tab đã ngắt kết nối vẫn phải hiện tên.
    return profileId && !isProfileConnected ? [{ name: profileName, value: profileId }, ...options] : options;
  }, [profiles, profileId, profileName, isProfileConnected]);
  const databaseOptions = useMemo(() => toOptions(databases ?? [], database), [databases, database]);
  const schemaOptions = useMemo(() => toOptions(picking ? [] : (schemas ?? []), schema), [picking, schemas, schema]);

  const onPick = useCallback(
    (change: Partial<ErdRequest>) => void pickTarget(tabId, { ...target, schema: '', ...change }),
    [pickTarget, tabId, target]
  );
  const onChangeProfile = useCallback(
    (value: string | null) => {
      const profile = profiles.find(p => p.id === value);
      if (!profile || profile.id === profileId) return;
      onPick({
        profileId: profile.id,
        profileName: profile.name,
        provider: profile.provider,
        // Hồ sơ không ghi database đăng nhập thì chờ người dùng chọn.
        database: profile.provider === 'sqlite' ? '' : (profile.config.database ?? ''),
      });
    },
    [profiles, profileId, onPick]
  );
  // Chọn lại database hiện tại (mở lại database đã đóng) thì giữ schema để không mất sơ đồ đang xem.
  const onChangeDatabase = useCallback(
    (value: string | null) => value && onPick({ database: value, schema: value === database ? schema : '' }),
    [onPick, database, schema]
  );
  const onChangeSchema = useCallback((value: string | null) => value && onPick({ schema: value }), [onPick]);

  return (
    <Group gap="xs" wrap="nowrap" flex={1} miw={0}>
      <Combobox
        value={profileId}
        onChange={onChangeProfile}
        data={profileOptions}
        placeholder={t('erd.picker.profile')}
        searchPlaceholder={t('sqlTab:search.placeholderProfile')}
        emptyText={t('erd.picker.connectedOnly')}
        {...PICKER_PROPS}
        style={PROFILE_STYLE}
      />
      {isMultiDatabase && (
        <Combobox
          value={database}
          onChange={onChangeDatabase}
          data={databaseOptions}
          placeholder={t('erd.picker.database')}
          searchPlaceholder={t('sqlTab:search.placeholderDatabase')}
          emptyText={t('sqlTab:search.emptyDatabase')}
          {...PICKER_PROPS}
        />
      )}
      {hasSchemas(provider) && (
        <Combobox
          value={schema}
          onChange={onChangeSchema}
          data={schemaOptions}
          placeholder={t('erd.schema')}
          searchPlaceholder={t('erd.picker.searchSchema')}
          emptyText={t('erd.picker.emptySchema')}
          disabled={picking}
          {...PICKER_PROPS}
        />
      )}
      {picking && (database || !isMultiDatabase) && <Loader size="xs" />}
    </Group>
  );
}

export default ErdPickers;
