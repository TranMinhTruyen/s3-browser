import { Divider, Group, Modal, Text } from '@mantine/core';
import { Info, TriangleAlert } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { createMantineModal, ModalProps } from '@/common/utils/modalUtils';
import { formatStringJson } from '@/common/utils/stringUtils';
import Button from '@/components/buttons/Button';
import ModalHeader from '@/components/modals/header/ModalHeader';
import { INFO_COLOR, WARNING_COLOR } from '@/components/modals/modalColors';

type ConfirmModalProps = ModalProps & {
  type: 'info' | 'warning';
  confirmCode: string;
  params?: Record<string, any> | { [x: string]: any } | null;
  /** Hộp xác nhận xoá: OK đỏ, Huỷ xám. */
  danger?: boolean;
};

export default createMantineModal<ConfirmModalProps, boolean>(props => {
  const { type, confirmCode, params, danger, mantine, size = 'sm', centered = true, ...restProps } = props;

  const { t } = useTranslation('confirmModal');

  const isInfo = type === 'info';
  const color = isInfo ? INFO_COLOR : WARNING_COLOR;
  const icon = isInfo ? <Info color={color} /> : <TriangleAlert color={color} />;
  const title = isInfo ? t('title.info') : t('title.warning');

  const text = formatStringJson(t(`confirmCode.${confirmCode}`), params);

  const { resolve, hide } = mantine.handler;

  const onClickOk = useCallback(() => {
    resolve(true);
    hide();
  }, [resolve, hide]);

  const onClickCancel = useCallback(() => {
    resolve(false);
    hide();
  }, [resolve, hide]);

  return (
    <Modal.Root {...mantine.props} size={size} centered={centered} {...restProps}>
      <Modal.Overlay />
      <Modal.Content>
        <ModalHeader title={title} icon={icon} onClose={mantine.props.onClose} />

        <Divider />

        <Modal.Body p="0.5rem">
          <Modal.Stack>
            <Text ta="center">{text}</Text>
          </Modal.Stack>
        </Modal.Body>

        <Divider />

        <Group p="0.5rem" justify="space-between" wrap="nowrap">
          <Button className="ds-pill" color={danger ? 'gray' : 'red'} onClick={onClickCancel}>
            {t('common:button.cancel')}
          </Button>
          <Button className="ds-pill" color={danger ? 'red' : 'green'} onClick={onClickOk}>
            {t('common:button.OK')}
          </Button>
        </Group>
      </Modal.Content>
    </Modal.Root>
  );
});
