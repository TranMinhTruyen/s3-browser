import { Divider, Group, Modal, Text, Title } from '@mantine/core';
import { TriangleAlert } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { createMantineModal, ModalProps } from '@/common/utils/modalUtils';
import Button from '@/components/buttons/Button';
import CloseButton from '@/components/buttons/CloseButton';
import { WARNING_BG_COLOR, WARNING_COLOR } from '@/components/modals/modalColors';

/** Lựa chọn của người dùng: nút chính (phải), nút phụ (giữa) hoặc Huỷ (gồm Escape, click ngoài, nút X). */
type SqlFileChoice = 'primary' | 'secondary' | 'cancel';

type SqlFileChoiceModalProps = ModalProps & {
  message: string;
  primaryLabel: string;
  secondaryLabel: string;
};

/** Modal 3 lựa chọn: hỏi lưu khi đóng tab và xử lý xung đột file khi lưu. */
export default createMantineModal<SqlFileChoiceModalProps, SqlFileChoice>(
  props => {
    const { message, primaryLabel, secondaryLabel, mantine, size = 'lg', centered = true, ...restProps } = props;

    const { t } = useTranslation('confirmModal');
    const { resolve, hide } = mantine.handler;

    const onClickChoice = useCallback(
      (choice: SqlFileChoice) => {
        resolve(choice);
        hide();
      },
      [resolve, hide]
    );
    const onClickCancel = useCallback(() => onClickChoice('cancel'), [onClickChoice]);
    const onClickSecondary = useCallback(() => onClickChoice('secondary'), [onClickChoice]);
    const onClickPrimary = useCallback(() => onClickChoice('primary'), [onClickChoice]);

    return (
      <Modal.Root {...mantine.props} size={size} centered={centered} {...restProps}>
        <Modal.Overlay />
        <Modal.Content>
          <Modal.Header
            pos="relative"
            p="0.5rem"
            mih="0"
            style={{ justifyContent: 'flex-end', backgroundColor: WARNING_BG_COLOR }}
          >
            <Group
              gap="xs"
              style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
            >
              <TriangleAlert color={WARNING_COLOR} />
              <Title order={4} style={{ color: WARNING_COLOR }}>
                {t('title.warning')}
              </Title>
            </Group>
            <CloseButton tooltip={t('common:button.close')} onClick={mantine.props.onClose} />
          </Modal.Header>

          <Divider />

          <Modal.Body p="0.5rem">
            <Modal.Stack>
              <Text ta="center">{message}</Text>
            </Modal.Stack>
          </Modal.Body>

          <Divider />

          <Group p="0.5rem" justify="space-between" wrap="nowrap">
            <Button onClick={onClickCancel} color="red">
              {t('common:button.cancel')}
            </Button>
            <Group gap="xs" wrap="nowrap">
              <Button variant="default" onClick={onClickSecondary}>
                {secondaryLabel}
              </Button>
              <Button onClick={onClickPrimary}>{primaryLabel}</Button>
            </Group>
          </Group>
        </Modal.Content>
      </Modal.Root>
    );
  },
  { cancelValue: 'cancel' }
);
