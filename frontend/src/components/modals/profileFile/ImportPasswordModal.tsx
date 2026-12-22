import { Divider, Group, Modal, Paper, Stack, Text } from '@mantine/core';
import { useForm } from '@mantine/form';
import type { ImportProfileInput } from '@wails/S3Browser/models';
import { FileUp } from 'lucide-react';
import { SyntheticEvent, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useUnmountSignal } from '@/common/hooks/useUnmountSignal';
import { createMantineModal } from '@/common/utils/modalUtils';
import Button from '@/components/buttons/Button';
import FieldInput from '@/components/inputs/FieldInput';
import ModalHeader from '@/components/modals/header/ModalHeader';

/** `T` là kiểu profile mà `onImport` trả về (S3 hoặc SQL); modal chỉ chuyển nó cho nơi gọi. */
export type ImportPasswordModalProps<T = unknown> = {
  path: string;
  name: string;
  onImport: (input: ImportProfileInput, signal: AbortSignal) => Promise<T | null | undefined>;
};

type ImportPasswordForm = {
  password: string;
};

const MIN_PASSWORD_LENGTH = 8;

/**
 * Yêu cầu mật khẩu của file profile đã mã hóa rồi nhập profile (mật khẩu chỉ tồn tại trong form này).
 * Trả về profile `onImport` trả về hoặc null nếu hủy. Nhập sai mật khẩu thì giữ modal mở để thử lại.
 * Tải qua `showImportPasswordModal` (lazy chunk).
 */
export default createMantineModal<ImportPasswordModalProps, unknown>(
  props => {
    const { path, name, onImport, mantine } = props;
    const { t } = useTranslation('importPasswordModal');
    const getSignal = useUnmountSignal();
    const { resolve, hide } = mantine.handler;

    const form = useForm<ImportPasswordForm>({
      initialValues: { password: '' },
      validate: {
        password: value => {
          if (!value) return 'V000001';
          // Đếm code point (không phải đơn vị UTF-16) để khớp với backend, nơi đếm rune.
          return [...value].length < MIN_PASSWORD_LENGTH ? `V000012:${MIN_PASSWORD_LENGTH}` : null;
        },
      },
    });

    const onSubmitImport = useCallback(
      async ({ password }: ImportPasswordForm) => {
        const profile = await onImport({ path, password }, getSignal() as AbortSignal);
        if (!profile) return;
        resolve(profile);
        hide();
      },
      [path, onImport, getSignal, resolve, hide]
    );

    const onSubmitForm = useCallback(
      (event: SyntheticEvent) => {
        event.preventDefault();
        void form.onSubmit(onSubmitImport)();
      },
      [form, onSubmitImport]
    );

    const onClickCancel = useCallback(() => {
      resolve(null);
      hide();
    }, [resolve, hide]);

    return (
      <Modal.Root
        {...mantine.props}
        centered
        size="md"
        closeOnEscape={!form.submitting}
        closeOnClickOutside={!form.submitting}
      >
        <Modal.Overlay />
        <form onSubmit={onSubmitForm}>
          <Modal.Content>
            <ModalHeader
              title={t('title')}
              icon={<FileUp />}
              closeDisabled={form.submitting}
              onClose={mantine.props.onClose}
            />

            <Divider />

            <Modal.Body p="0.5rem">
              <Paper withBorder p="0.5rem">
                <Stack gap="0.5rem">
                  <Text size="sm">{t('description', { name })}</Text>
                  <FieldInput
                    type="password"
                    label={t('label.password')}
                    autoComplete="off"
                    withAsterisk
                    data-autofocus
                    {...form.getInputProps('password')}
                  />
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
                {t('button.import')}
              </Button>
            </Group>
          </Modal.Content>
        </form>
      </Modal.Root>
    );
  },
  { cancelValue: null }
);
