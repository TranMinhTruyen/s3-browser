import { Divider, Group, Modal, Text } from '@mantine/core';
import { TriangleAlert } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { createMantineModal, ModalProps } from '@/common/utils/modalUtils';
import Button from '@/components/buttons/Button';
import ModalHeader from '@/components/modals/header/ModalHeader';
import { WARNING_COLOR } from '@/components/modals/modalColors';

/** Lựa chọn của người dùng: nút chính (phải), nút phụ (giữa) hoặc Huỷ (gồm Escape, click ngoài, nút X). */
type SqlFileChoice = 'primary' | 'secondary' | 'cancel';

type SqlFileChoiceModalProps = ModalProps & {
  message: string;
  primaryLabel: string;
  secondaryLabel: string;
  /** Màu nút phụ: `green` khi nút phụ cũng lưu (Save as), mặc định `gray`. */
  secondaryColor?: 'gray' | 'green';
};

/** Modal 3 lựa chọn: hỏi lưu khi đóng tab và xử lý xung đột file khi lưu. */
export default createMantineModal<SqlFileChoiceModalProps, SqlFileChoice>(
  props => {
    const {
      message,
      primaryLabel,
      secondaryLabel,
      secondaryColor = 'gray',
      mantine,
      size = 'lg',
      centered = true,
      ...restProps
    } = props;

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
          <ModalHeader
            title={t('title.warning')}
            icon={<TriangleAlert color={WARNING_COLOR} />}
            onClose={mantine.props.onClose}
          />

          <Divider />

          <Modal.Body p="0.5rem">
            <Modal.Stack>
              <Text ta="center">{message}</Text>
            </Modal.Stack>
          </Modal.Body>

          <Divider />

          <Group p="0.5rem" justify="space-between" wrap="nowrap">
            <Button className="ds-pill" color="red" onClick={onClickCancel}>
              {t('common:button.cancel')}
            </Button>
            <Group gap="xs" wrap="nowrap">
              <Button className="ds-pill" color={secondaryColor} onClick={onClickSecondary}>
                {secondaryLabel}
              </Button>
              <Button className="ds-pill" color="green" onClick={onClickPrimary}>
                {primaryLabel}
              </Button>
            </Group>
          </Group>
        </Modal.Content>
      </Modal.Root>
    );
  },
  { cancelValue: 'cancel' }
);
