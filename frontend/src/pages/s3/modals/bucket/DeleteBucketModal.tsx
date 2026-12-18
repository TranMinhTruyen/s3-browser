import { Center, Divider, Group, Loader, Modal, Paper, Stack, Text } from '@mantine/core';
import { DeleteBucket, GetBucketDeleteInfo } from '@wails/S3Browser/internal/handlers/buckethandler';
import { DeleteBucketInfoOutput, DeleteBucketOutput } from '@wails/S3Browser/models/bucket';
import { Output } from '@wails/S3Browser/models/common';
import { Trash2 } from 'lucide-react';
import { type ChangeEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callIPC } from '@/common/utils/ipcUtils';
import { createMantineModal, ModalProps } from '@/common/utils/modalUtils';
import Button from '@/components/buttons/Button';
import FieldInput from '@/components/inputs/FieldInput';
import ModalHeader from '@/components/modals/header/ModalHeader';
import { showDeleteResultModal } from '@/components/modals/lazyModals';

type DeleteBucketModalProps = ModalProps & {
  connectionId: string;
  profileName?: string;
  bucket: string;
};

const WARNING_TEXT_COLOR = 'var(--ds-warning)';
const ERROR_TEXT_COLOR = 'var(--ds-danger)';

/**
 * Yêu cầu người dùng nhập tên bucket trước khi xóa, kèm cảnh báo dựa trên nội dung bucket.
 * Trả về kết quả xóa nếu bucket hoặc một số đối tượng trong đó đã bị xóa; ngược lại trả về null (đã hủy hoặc thất bại).
 */
export default createMantineModal<DeleteBucketModalProps, DeleteBucketOutput | null>(props => {
  const { connectionId, profileName, bucket, mantine, size = 'md', centered = true, ...rest } = props;

  const { t } = useTranslation('deleteBucketModal');

  // undefined khi đang kiểm tra, null nếu kiểm tra thất bại.
  const [info, setInfo] = useState<DeleteBucketInfoOutput | null>();
  const [confirmName, setConfirmName] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Đóng modal bằng bất kỳ cách nào cũng hủy thao tác kiểm tra đang chạy để kết quả về muộn không cập nhật state.
  useEffect(() => {
    const ctrl = new AbortController();
    callIPC(GetBucketDeleteInfo, [{ connectionId, profileName, bucket }], { signal: ctrl.signal }).then(output => {
      if (!ctrl.signal.aborted) setInfo(output ?? null);
    });
    return () => ctrl.abort();
  }, [connectionId, profileName, bucket]);

  // Kiểm tra thất bại và callIPC đã thông báo cho người dùng: không còn gì cần xác nhận.
  useEffect(() => {
    if (info !== null) return;
    mantine.handler.resolve(null);
    mantine.handler.hide();
  }, [info, mantine.handler]);

  const objectLockBlocked = !!info?.objectLock && info.empty === false;
  const canDelete = !!info && !objectLockBlocked && confirmName === bucket;

  const onChangeConfirmName = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => setConfirmName(e.currentTarget.value),
    []
  );

  const onClickCancel = useCallback(() => {
    mantine.handler.resolve(null);
    mantine.handler.hide();
  }, [mantine.handler]);

  const onClickDelete = useCallback(async () => {
    setDeleting(true);
    // Không hủy từ đây: thao tác xóa dở dang có thể làm bucket bị xóa một phần mà không thông báo cho người dùng.
    let result: DeleteBucketOutput | undefined;
    const onResult = (output?: Output<DeleteBucketOutput>) => {
      result = output?.body;
    };
    await callIPC(DeleteBucket, [{ connectionId, profileName, bucket }], {
      resolveAction: onResult,
      rejectAction: onResult,
    });
    const changed = !!result && (result.bucketDeleted || result.deleted > 0 || result.failed > 0);
    if (result && result.failed > 0) {
      showDeleteResultModal({ deleted: result.deleted, failed: result.failed, failures: result.failures });
    }
    mantine.handler.resolve(changed ? (result ?? null) : null);
    mantine.handler.hide();
  }, [connectionId, profileName, bucket, mantine.handler]);

  return (
    <Modal.Root
      {...mantine.props}
      closeOnEscape={mantine.props.closeOnEscape && !deleting}
      closeOnClickOutside={mantine.props.closeOnClickOutside && !deleting}
      size={size}
      centered={centered}
      {...rest}
    >
      <Modal.Overlay />
      <Modal.Content>
        <ModalHeader title={t('title')} icon={<Trash2 />} hideClose={deleting} onClose={mantine.props.onClose} />

        <Divider />

        <Modal.Body p="0.5rem">
          <Paper withBorder p="0.5rem">
            {!info ? (
              <Center py="md">
                <Loader size="sm" aria-label={t('checking')} />
              </Center>
            ) : (
              <Stack gap="0.5rem">
                {objectLockBlocked ? (
                  <Text c={ERROR_TEXT_COLOR}>{t('warning.objectLockBlocked', { bucket })}</Text>
                ) : (
                  <>
                    <Text c={ERROR_TEXT_COLOR}>{t('warning.irreversible')}</Text>
                    {info.empty === false ? <Text c={WARNING_TEXT_COLOR}>{t('warning.notEmpty')}</Text> : null}
                    {info.empty == null ? <Text c={WARNING_TEXT_COLOR}>{t('warning.unknown')}</Text> : null}
                    {info.versioning && info.versioning !== 'Off' ? (
                      <Text c={WARNING_TEXT_COLOR}>{t('warning.versioned')}</Text>
                    ) : null}
                    {info.objectLock && info.empty == null ? (
                      <Text c={WARNING_TEXT_COLOR}>{t('warning.objectLockUnknown')}</Text>
                    ) : null}
                  </>
                )}
                <FieldInput
                  data-autofocus
                  label={t('label.confirmName', { bucket })}
                  placeholder={t('placeholder.confirmName')}
                  disabled={objectLockBlocked || deleting}
                  value={confirmName}
                  onChange={onChangeConfirmName}
                />
                {deleting ? <Text c="dimmed">{t('deleting')}</Text> : null}
              </Stack>
            )}
          </Paper>
        </Modal.Body>

        <Divider />

        <Group p="0.5rem" justify={deleting ? 'flex-end' : 'space-between'} wrap="nowrap">
          {deleting ? null : (
            <Button className="ds-pill" variant="outline" onClick={onClickCancel}>
              {t('common:button.cancel')}
            </Button>
          )}
          <Button
            className="ds-pill"
            variant="filled"
            color="red"
            onClick={onClickDelete}
            disabled={!canDelete}
            loading={deleting}
          >
            {t('delete')}
          </Button>
        </Group>
      </Modal.Content>
    </Modal.Root>
  );
});
