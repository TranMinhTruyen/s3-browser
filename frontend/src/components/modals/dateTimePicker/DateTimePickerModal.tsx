import '@mantine/dates/styles.css';
import 'dayjs/locale/vi';
import 'dayjs/locale/ja';
import 'dayjs/locale/zh-cn';
import 'dayjs/locale/zh-tw';
import 'dayjs/locale/ru';
import 'dayjs/locale/de';
import { Divider, Group, Modal, Paper, Stack } from '@mantine/core';
import { DatePicker, TimePicker } from '@mantine/dates';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type DateTimeTarget, formatDateTime, nowParts, parseDateTime } from '@/common/utils/dateTimeValue';
import { createMantineModal, ModalProps } from '@/common/utils/modalUtils';
import Button from '@/components/buttons/Button';
import CloseButton from '@/components/buttons/CloseButton';

type DateTimePickerModalProps = ModalProps & {
  target: DateTimeTarget;
  /** Chuỗi hiện tại của ô; không đọc được (NULL, rỗng, chữ lạ) thì hộp mở ở thời điểm hiện tại. */
  text: string;
};

/** Mã ngôn ngữ app -> mã locale dayjs đã nạp ở trên. */
const dayjsLocale = (language: string) => language.toLowerCase();

const TITLE_KEY = { date: 'picker.date', time: 'picker.time', datetime: 'picker.dateTime' } as const;

/** Chọn ngày (lịch) và giờ HH:mm:ss; trả chuỗi mới giữ `sep`/phần lẻ giây/offset của giá trị cũ (Q61=A). */
export default createMantineModal<DateTimePickerModalProps, string>(props => {
  const { target, text, mantine, centered = true, size = 'auto', ...restProps } = props;
  const { kind } = target;
  const { t, i18n } = useTranslation('tableStructure');

  const [parts] = useState(() => parseDateTime(text, kind) ?? nowParts(target));
  const [date, setDate] = useState(parts.date);
  const [time, setTime] = useState(parts.time);
  const [month, setMonth] = useState(parts.date);

  const { resolve, hide } = mantine.handler;

  const onChangeDate = useCallback((value: string | null) => {
    if (value !== null) setDate(value);
  }, []);

  const onClickToday = useCallback(() => {
    const today = nowParts(target).date;
    setDate(today);
    setMonth(today);
  }, [target]);

  const onClickOk = useCallback(() => {
    resolve(formatDateTime({ ...parts, date, time }, kind));
    hide();
  }, [resolve, hide, parts, date, time, kind]);

  return (
    <Modal.Root {...mantine.props} size={size} centered={centered} {...restProps}>
      <Modal.Overlay />
      <Modal.Content data-date-time-picker>
        <Modal.Header p="0.5rem" mih="0">
          <Modal.Title>{t(TITLE_KEY[kind])}</Modal.Title>
          <CloseButton tooltip={t('common:button.close')} onClick={mantine.props.onClose} />
        </Modal.Header>

        <Divider />

        <Modal.Body p="0.5rem">
          <Paper withBorder p="0.5rem">
            <Stack gap="0.5rem">
              {kind !== 'time' && (
                <>
                  <DatePicker
                    value={date}
                    onChange={onChangeDate}
                    date={month}
                    onDateChange={setMonth}
                    locale={dayjsLocale(i18n.language)}
                  />
                  <Button size="xs" variant="light" onClick={onClickToday}>
                    {t('picker.today')}
                  </Button>
                </>
              )}
              {kind !== 'date' && (
                <TimePicker
                  withSeconds
                  withDropdown
                  defaultValue={parts.time}
                  onChange={setTime}
                  hoursInputLabel={t('picker.hours')}
                  minutesInputLabel={t('picker.minutes')}
                  secondsInputLabel={t('picker.seconds')}
                  popoverProps={{ zIndex: mantine.props.zIndex + 1 }}
                />
              )}
            </Stack>
          </Paper>
        </Modal.Body>

        <Divider />

        <Group p="0.5rem" justify="space-between" wrap="nowrap">
          <Button onClick={mantine.props.onClose} color="red">
            {t('common:button.cancel')}
          </Button>
          <Button onClick={onClickOk} disabled={kind !== 'date' && time === ''}>
            {t('common:button.OK')}
          </Button>
        </Group>
      </Modal.Content>
    </Modal.Root>
  );
});
