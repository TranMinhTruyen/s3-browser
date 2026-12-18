import { Divider, Group, Modal, Text } from '@mantine/core';
import { TriangleAlert } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { createMantineModal, ModalProps } from '@/common/utils/modalUtils';
import Button from '@/components/buttons/Button';
import ModalHeader from '@/components/modals/header/ModalHeader';
import { WARNING_COLOR } from '@/components/modals/modalColors';

type UnsavedSettingChoice = 'back' | 'discard' | 'save';

/** Hỏi cách xử lý cài đặt chưa lưu; đóng hộp thoại (X, Esc, bấm bên ngoài) được tính là `back`. */
export default createMantineModal<ModalProps, UnsavedSettingChoice>(
  props => {
    const { mantine, size = 'lg', centered = true, ...restProps } = props;

    const { t } = useTranslation('settingModal');
    const { resolve, hide } = mantine.handler;

    const choose = useCallback(
      (choice: UnsavedSettingChoice) => {
        resolve(choice);
        hide();
      },
      [resolve, hide]
    );
    const onClickBack = useCallback(() => choose('back'), [choose]);
    const onClickDiscard = useCallback(() => choose('discard'), [choose]);
    const onClickSave = useCallback(() => choose('save'), [choose]);

    return (
      <Modal.Root {...mantine.props} size={size} centered={centered} {...restProps}>
        <Modal.Overlay />
        <Modal.Content>
          <ModalHeader
            title={t('unsaved.title')}
            icon={<TriangleAlert color={WARNING_COLOR} />}
            onClose={mantine.props.onClose}
          />

          <Divider />

          <Modal.Body p="0.5rem">
            <Text ta="center">{t('unsaved.message')}</Text>
          </Modal.Body>

          <Divider />

          {/* Back on the left (like Cancel), actions on the right. */}
          <Group p="0.5rem" justify="space-between" wrap="nowrap">
            <Button className="ds-pill" variant="outline" onClick={onClickBack}>
              {t('unsaved.button.back')}
            </Button>
            <Group gap="xs" wrap="nowrap">
              <Button className="ds-pill" variant="outline" onClick={onClickDiscard}>
                {t('unsaved.button.discard')}
              </Button>
              <Button className="ds-pill" variant="filled" onClick={onClickSave}>
                {t('unsaved.button.save')}
              </Button>
            </Group>
          </Group>
        </Modal.Content>
      </Modal.Root>
    );
  },
  { cancelValue: 'back' }
);
