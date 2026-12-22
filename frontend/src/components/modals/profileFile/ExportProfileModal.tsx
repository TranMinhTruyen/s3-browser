import { Divider, Group, Modal, Paper, Stack } from '@mantine/core';
import { useForm } from '@mantine/form';
import type { ExportProfileInput } from '@wails/S3Browser/models';
import { FileDown } from 'lucide-react';
import { SyntheticEvent, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useUnmountSignal } from '@/common/hooks/useUnmountSignal';
import { createMantineModal } from '@/common/utils/modalUtils';
import Button from '@/components/buttons/Button';
import CheckBoxInput from '@/components/inputs/CheckBoxInput';
import FieldInput from '@/components/inputs/FieldInput';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import ModalHeader from '@/components/modals/header/ModalHeader';

type ExportProfileModalProps = {
  profile: { id: string; name: string };
  hasSecret: boolean;
  /** Ghi file; trả về đường dẫn đã ghi, chuỗi rỗng nếu hủy hộp thoại lưu, null/undefined nếu thất bại. */
  onExport: (input: ExportProfileInput, signal: AbortSignal) => Promise<string | null | undefined>;
};

type ExportProfileForm = {
  includeSecret: boolean;
  password: string;
  confirmPassword: string;
};

const MIN_PASSWORD_LENGTH = 8;

/**
 * Xuất một profile ra file JSON được chọn trong hộp thoại lưu của hệ thống; có thể xuất kèm thông tin bí mật được mã hóa
 * bằng mật khẩu nhập tại đây (chỉ lưu trong form này). Trả về true khi ghi file xong, false nếu hủy.
 * Hủy hộp thoại lưu sẽ giữ modal mở. Tải qua `showExportProfileModal` (lazy chunk).
 */
export default createMantineModal<ExportProfileModalProps, boolean>(
  props => {
    const { profile, hasSecret, onExport, mantine } = props;
    const { t } = useTranslation('exportProfileModal');
    const getSignal = useUnmountSignal();
    const { resolve, hide } = mantine.handler;

    const form = useForm<ExportProfileForm>({
      initialValues: { includeSecret: false, password: '', confirmPassword: '' },
      validate: {
        password: (value, values) => {
          if (!values.includeSecret) return null;
          if (!value) return 'V000001';
          // Đếm code point (không phải đơn vị UTF-16) để khớp với backend, nơi đếm rune.
          return [...value].length < MIN_PASSWORD_LENGTH ? `V000012:${MIN_PASSWORD_LENGTH}` : null;
        },
        confirmPassword: (value, values) => (values.includeSecret && value !== values.password ? 'V000011' : null),
      },
    });

    const onSubmitExport = useCallback(
      async ({ includeSecret, password }: ExportProfileForm) => {
        // Không xuất thông tin bí mật đã lưu trừ khi được đánh dấu: hỏi xác nhận trước; hủy sẽ giữ modal mở.
        if (hasSecret && !includeSecret) {
          const confirmed = await ConfirmModal.show({
            type: 'warning',
            confirmCode: 'C000011',
            params: { name: profile.name },
          });
          if (!confirmed) return;
        }
        const path = await onExport(
          { id: profile.id, includeSecret, password: includeSecret ? password : undefined },
          getSignal() as AbortSignal
        );
        // Đường dẫn rỗng nghĩa là đã hủy hộp thoại lưu, null nghĩa là thất bại: cả hai trường hợp đều giữ modal mở.
        if (!path) return;
        resolve(true);
        hide();
      },
      [profile.id, profile.name, hasSecret, onExport, getSignal, resolve, hide]
    );

    const onSubmitForm = useCallback(
      (event: SyntheticEvent) => {
        event.preventDefault();
        void form.onSubmit(onSubmitExport)();
      },
      [form, onSubmitExport]
    );

    const onClickCancel = useCallback(() => {
      resolve(false);
      hide();
    }, [resolve, hide]);

    return (
      <Modal.Root
        {...mantine.props}
        closeOnEscape={mantine.props.closeOnEscape && !form.submitting}
        closeOnClickOutside={mantine.props.closeOnClickOutside && !form.submitting}
        centered
        size="md"
      >
        <Modal.Overlay />
        <form onSubmit={onSubmitForm}>
          <Modal.Content>
            <ModalHeader
              title={t('title')}
              icon={<FileDown />}
              hideClose={form.submitting}
              onClose={mantine.props.onClose}
            />

            <Divider />

            <Modal.Body p="0.5rem">
              <Paper withBorder p="0.5rem">
                <Stack gap="0.5rem">
                  <CheckBoxInput
                    label={t('label.includeSecret')}
                    description={hasSecret ? t('hint.includeSecret') : t('hint.noSavedSecret')}
                    disabled={!hasSecret}
                    {...form.getInputProps('includeSecret', { type: 'checkbox' })}
                  />
                  {form.values.includeSecret ? (
                    <>
                      <FieldInput
                        type="password"
                        label={t('label.password')}
                        autoComplete="off"
                        withAsterisk
                        data-autofocus
                        {...form.getInputProps('password')}
                      />
                      <FieldInput
                        type="password"
                        label={t('label.confirmPassword')}
                        autoComplete="off"
                        withAsterisk
                        {...form.getInputProps('confirmPassword')}
                      />
                    </>
                  ) : null}
                </Stack>
              </Paper>
            </Modal.Body>

            <Divider />

            <Group p="0.5rem" justify="space-between" wrap="nowrap">
              <Button
                type="button"
                className="ds-pill"
                variant="outline"
                onClick={onClickCancel}
                disabled={form.submitting}
              >
                {t('common:button.cancel')}
              </Button>
              <Button type="submit" className="ds-pill" variant="filled" loading={form.submitting}>
                {t('button.export')}
              </Button>
            </Group>
          </Modal.Content>
        </form>
      </Modal.Root>
    );
  },
  { cancelValue: false }
);
