import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useModalStackStore } from '@/common/stores/modalStackStore';
import { type DateTimeTarget, MONGO_DATE_TARGET } from '@/common/utils/dateTimeValue';
import DateTimePickerModal from '@/components/modals/dateTimePicker/DateTimePickerModal';
import i18n from '@/locales/i18n';
import { fillsByName } from '@/test/_helpers/buttonFill';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const flush = () => act(async () => {});

const DATETIME: DateTimeTarget = { kind: 'datetime', sep: ' ', tail: '', utc: false };
const DATE: DateTimeTarget = { kind: 'date', sep: ' ', tail: '', utc: false };
const TIME: DateTimeTarget = { kind: 'time', sep: ' ', tail: '', utc: false };

async function open(target: DateTimeTarget, text: string) {
  renderWithProviders(<div />);
  let result!: Promise<string | null>;
  act(() => {
    result = DateTimePickerModal.show({ target, text });
  });
  await flush();
  // Bọc trong object: `await` một Promise trần sẽ chờ modal đóng.
  return { result };
}

// Ngày của tháng đang hiện (lịch còn hiện vài ngày tháng kế nên khoá theo tên tháng).
const dayButton = (day: number, month = 'January') =>
  screen.getByRole('button', { name: new RegExp(`^${day} ${month}`) });

describe('DateTimePickerModal', () => {
  beforeEach(() => {
    useModalStackStore.getState().reset();
  });

  afterEach(async () => {
    vi.useRealTimers();
    await i18n.changeLanguage('en');
  });

  it('opens on the month and time of the cell text, and keeps fraction/sep on OK after picking a day', async () => {
    const { result } = await open(DATETIME, '2024-01-02 03:04:05.5');

    expect(screen.getByText('Date and time')).toBeInTheDocument();
    expect(screen.getByText('January 2024')).toBeInTheDocument();
    expect(dayButton(2)).toHaveAttribute('data-selected');
    expect(screen.getByRole('spinbutton', { name: 'Hours' })).toHaveValue('03');
    expect(screen.getByRole('spinbutton', { name: 'Minutes' })).toHaveValue('04');
    expect(screen.getByRole('spinbutton', { name: 'Seconds' })).toHaveValue('05');

    await userEvent.click(dayButton(9));
    expect(dayButton(9)).toHaveAttribute('data-selected');
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));

    await expect(result).resolves.toBe('2024-01-09 03:04:05.5');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it.each([
    ['datetime', DATETIME, '2024-01-02 03:04:05', 'Date and time'],
    ['date', DATE, '2024-01-02', 'Date'],
    ['time', TIME, '03:04:05', 'Time'],
  ])('names the dialog after its %s title', async (_kind, target, text, name) => {
    await open(target, text);

    expect(screen.getByRole('dialog', { name })).toBeInTheDocument();
  });

  it('keeps the selected day when the same day is clicked again (null change ignored)', async () => {
    const { result } = await open(DATETIME, '2024-01-02 03:04:05');

    await userEvent.click(dayButton(2));
    expect(dayButton(2)).toHaveAttribute('data-selected');
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));

    await expect(result).resolves.toBe('2024-01-02 03:04:05');
  });

  it('writes the typed time', async () => {
    const { result } = await open(DATETIME, '2024-01-02T03:04:05.678Z');

    const hours = screen.getByRole('spinbutton', { name: 'Hours' });
    await userEvent.clear(hours);
    await userEvent.type(hours, '10');
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));

    await expect(result).resolves.toBe('2024-01-02T10:04:05.678Z');
  });

  it('resolves null on Cancel', async () => {
    const { result } = await open(DATETIME, '2024-01-02 03:04:05');

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await expect(result).resolves.toBeNull();
  });

  it('resolves null on Esc', async () => {
    const { result } = await open(DATETIME, '2024-01-02 03:04:05');

    await userEvent.keyboard('{Escape}');

    await expect(result).resolves.toBeNull();
  });

  describe('time fields are uncontrolled (Backspace in one field keeps the others)', () => {
    const field = (name: string) => screen.getByRole('spinbutton', { name });

    it('Backspace in Hours keeps Minutes and Seconds; typing new hours then OK writes the new time', async () => {
      const { result } = await open(DATETIME, '2024-01-02 03:04:05');

      await userEvent.click(field('Hours'));
      await userEvent.keyboard('{Backspace}');
      expect(field('Minutes')).toHaveValue('04');
      expect(field('Seconds')).toHaveValue('05');
      expect(screen.getByRole('button', { name: 'OK' })).toBeDisabled();

      await userEvent.keyboard('10');
      expect(field('Hours')).toHaveValue('10');
      expect(screen.getByRole('button', { name: 'OK' })).toBeEnabled();
      await userEvent.click(screen.getByRole('button', { name: 'OK' }));

      await expect(result).resolves.toBe('2024-01-02 10:04:05');
    });

    it('time kind: Backspace in Minutes keeps Hours and Seconds', async () => {
      await open(TIME, '03:04:05');

      await userEvent.click(field('Minutes'));
      await userEvent.keyboard('{Backspace}');

      expect(field('Hours')).toHaveValue('03');
      expect(field('Seconds')).toHaveValue('05');
      expect(screen.getByRole('button', { name: 'OK' })).toBeDisabled();
    });

    it('date kind has no time fields and OK stays enabled', async () => {
      await open(DATE, '2024-01-02');

      expect(screen.queryByRole('spinbutton', { name: 'Hours' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'OK' })).toBeEnabled();
    });

    it('Today does not change the time fields', async () => {
      const { result } = await open(DATETIME, '2020-03-15 08:09:10');

      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 10, 12, 0, 0));
      await userEvent.click(screen.getByRole('button', { name: 'Today' }), { delay: null });
      vi.useRealTimers();

      expect(field('Hours')).toHaveValue('08');
      expect(field('Minutes')).toHaveValue('09');
      expect(field('Seconds')).toHaveValue('10');
      await userEvent.click(screen.getByRole('button', { name: 'OK' }));
      await expect(result).resolves.toBe('2026-12-10 08:09:10');
    });
  });

  it('resolves null when closed with the X button', async () => {
    const { result } = await open(DATETIME, '2024-01-02 03:04:05');

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    await expect(result).resolves.toBeNull();
  });

  it('Today jumps the calendar to the current day and keeps the time', async () => {
    const { result } = await open(DATETIME, '2020-03-15 08:09:10');
    expect(screen.getByText('March 2020')).toBeInTheDocument();

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 10, 12, 0, 0));
    await userEvent.click(screen.getByRole('button', { name: 'Today' }), { delay: null });
    vi.useRealTimers();

    expect(screen.getByText('December 2026')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    await expect(result).resolves.toBe('2026-12-10 08:09:10');
  });

  it.each([
    ['NULL', ''],
    ['unix number', '1704164645'],
    ['free text', 'not-a-date'],
  ])('opens at the current time and overwrites with the default sep/tail when the text is %s', async (_n, text) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.UTC(2025, 5, 7, 8, 9, 10)));
    const { result } = await open(MONGO_DATE_TARGET, text);
    vi.useRealTimers();

    expect(screen.getByText('June 2025')).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Hours' })).toHaveValue('08');
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));

    await expect(result).resolves.toBe('2025-06-07T08:09:10.000Z');
  });

  it('date kind: shows the calendar only and returns just the date', async () => {
    const { result } = await open(DATE, '2024-01-02');

    expect(screen.getByText('Date')).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'Hours' })).not.toBeInTheDocument();
    await userEvent.click(dayButton(20));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));

    await expect(result).resolves.toBe('2024-01-20');
  });

  it('time kind: shows the time fields only and returns time with its tail', async () => {
    const { result } = await open({ ...TIME, tail: '+00', utc: true }, '03:04:05+07');

    expect(screen.getByText('Time')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument();
    expect(screen.queryByText(/January/)).not.toBeInTheDocument();
    const minutes = screen.getByRole('spinbutton', { name: 'Minutes' });
    await userEvent.clear(minutes);
    await userEvent.type(minutes, '30');
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));

    await expect(result).resolves.toBe('03:30:05+07');
  });

  it('disables OK when the time is cleared', async () => {
    await open(DATETIME, '2024-01-02 03:04:05');
    const hours = screen.getByRole('spinbutton', { name: 'Hours' });
    const minutes = screen.getByRole('spinbutton', { name: 'Minutes' });
    const seconds = screen.getByRole('spinbutton', { name: 'Seconds' });
    // TimePicker tự xử lý phím xoá: Backspace xoá từng ô.
    for (const field of [hours, minutes, seconds]) {
      await userEvent.click(field);
      await userEvent.keyboard('{Backspace}{Backspace}');
    }

    expect(screen.getByRole('button', { name: 'OK' })).toBeDisabled();
  });

  it('places Cancel on the left and OK on the right of a non-wrapping footer', async () => {
    await open(DATETIME, '2024-01-02 03:04:05');

    const footer = screen.getByRole('button', { name: 'Cancel' }).parentElement as HTMLElement;
    expect(footer.style.getPropertyValue('--group-wrap')).toBe('nowrap');
    expect(Array.from(footer.querySelectorAll('button')).map(b => b.textContent)).toEqual(['Cancel', 'OK']);
  });

  it.each([
    ['vi', 'Tháng 1'],
    ['zh-CN', '一月'],
    ['zh-TW', '一月'],
  ])('shows month names in %s', async (language, month) => {
    await i18n.changeLanguage(language);
    await open(DATETIME, '2024-01-02 03:04:05');

    expect(screen.getByText(new RegExp(month, 'i'))).toBeInTheDocument();
  });

  it('SP-22 F7: fills Today gray, Cancel red and OK green', async () => {
    await open(DATETIME, '2026-01-15 10:00:00');

    // Đọc màu rồi đóng modal trước khi assert, để case đỏ không bỏ lại cập nhật ngoài `act`.
    const fills = fillsByName('Today', 'Cancel', 'OK');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    expect(fills).toEqual({ Today: 'gray', Cancel: 'red', OK: 'green' });
  });
});
