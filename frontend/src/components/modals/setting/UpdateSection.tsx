import { Group, Paper, Stack, Text, Title } from '@mantine/core';
import { Browser } from '@wailsio/runtime';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useUpdateStore } from '@/common/stores/updateStore';
import { formatStringJson } from '@/common/utils/stringUtils';
import Button from '@/components/buttons/Button';
import UpdateProgress from '@/components/display/UpdateProgress';

/** Khối "Update" trong modal thiết lập: phiên bản, kiểm tra thủ công, tải/cài đặt và liên kết bản phát hành. */
function UpdateSection() {
  const { t } = useTranslation('settingModal', { keyPrefix: 'update' });
  const { t: tRoot } = useTranslation();

  const { supported, state, currentVersion, version, releaseUrl, written, total, errorCode } = useUpdateStore(
    useShallow(s => ({
      supported: s.supported,
      state: s.state,
      currentVersion: s.currentVersion,
      version: s.version,
      releaseUrl: s.releaseUrl,
      written: s.written,
      total: s.total,
      errorCode: s.errorCode,
    }))
  );
  const check = useUpdateStore(s => s.check);
  const download = useUpdateStore(s => s.download);
  const install = useUpdateStore(s => s.install);

  // Chỉ render nút khi đã có `releaseUrl`.
  const onClickViewRelease = useCallback(() => void Browser.OpenURL(releaseUrl as string), [releaseUrl]);

  if (!supported) return null;

  const busy = state === 'checking' || state === 'downloading';
  // Mã thông báo lỗi từ backend (ví dụ UPE003); state không có mã sẽ dùng thông báo chung.
  const status =
    state === 'error' && errorCode
      ? formatStringJson(tRoot(`ipcMessage:update.${errorCode}`), { version })
      : t(`status.${state}`, { version });

  return (
    <Paper withBorder p="0.5rem">
      <Stack gap="xs">
        <Title order={5}>{t('title')}</Title>
        <Text size="sm">{t('currentVersion', { version: currentVersion })}</Text>
        <Text size="sm" c={state === 'error' ? 'var(--mantine-color-error)' : 'dimmed'}>
          {status}
        </Text>
        {state === 'downloading' ? <UpdateProgress written={written} total={total} /> : null}
        <Group gap="xs" wrap="nowrap">
          <Button className="ds-pill" variant="outline" onClick={check} disabled={busy}>
            {t('check')}
          </Button>
          {state === 'available' ? (
            <Button className="ds-pill" variant="filled" onClick={download}>
              {t('download')}
            </Button>
          ) : null}
          {state === 'ready' ? (
            <Button className="ds-pill" variant="filled" onClick={install}>
              {t('install')}
            </Button>
          ) : null}
          {releaseUrl ? (
            <Button className="ds-pill" variant="outline" onClick={onClickViewRelease}>
              {t('viewRelease')}
            </Button>
          ) : null}
        </Group>
      </Stack>
    </Paper>
  );
}
export default UpdateSection;
