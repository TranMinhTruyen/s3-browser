import { Group, Modal } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import CloseButton from '@/components/buttons/CloseButton';
import TruncatedText from '@/components/display/TruncatedText';
import classes from '@/components/modals/header/ModalHeader.module.css';

type ModalHeaderProps = {
  title: string;
  icon?: ReactNode;
  onClose: () => void;
  /** Vô hiệu nút X (đang gửi). */
  closeDisabled?: boolean;
  /** Ẩn nút X; cột phải vẫn giữ chỗ để tiêu đề không lệch. */
  hideClose?: boolean;
};

/** Header chung của modal: icon và tiêu đề cùng một hàng ở giữa (dài thì cắt, có tooltip), nút X bên phải. */
function ModalHeader({ title, icon, onClose, closeDisabled, hideClose }: ModalHeaderProps) {
  const { t } = useTranslation('common');

  return (
    <Modal.Header className={classes.header} px="0.5rem" py="0.375rem" mih="2.75rem">
      <span />
      <Group gap="xs" wrap="nowrap" miw={0}>
        {icon && <span className={classes.icon}>{icon}</span>}
        <Modal.Title className="ds-title" miw={0}>
          <TruncatedText inherit>{title}</TruncatedText>
        </Modal.Title>
      </Group>
      <span className={classes.close}>
        {!hideClose && <CloseButton tooltip={t('button.close')} disabled={closeDisabled} onClick={onClose} />}
      </span>
    </Modal.Header>
  );
}

export default ModalHeader;
