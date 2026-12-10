import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useModalStackStore } from '@/common/stores/modalStackStore';
import DateTimePickerModal from '@/components/modals/dateTimePicker/DateTimePickerModal';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// DatePicker mặc định không phát `null` (allowDeselect tắt) nên giả lập thư viện phát `null` để kiểm tra hộp bỏ qua nó.
vi.mock('@mantine/dates', async importOriginal => {
  const actual = await importOriginal<typeof import('@mantine/dates')>();
  return {
    ...actual,
    DatePicker: (props: { onChange: (value: string | null) => void }) => (
      <button type="button" onClick={() => props.onChange(null)}>
        emit-null
      </button>
    ),
  };
});

describe('DateTimePickerModal ignores a null date change', () => {
  beforeEach(() => {
    useModalStackStore.getState().reset();
  });

  it('keeps the previous date when the calendar reports null', async () => {
    renderWithProviders(<div />);
    let result!: Promise<string | null>;
    act(() => {
      result = DateTimePickerModal.show({
        target: { kind: 'datetime', sep: ' ', tail: '', utc: false },
        text: '2024-01-02 03:04:05',
      });
    });
    await act(async () => {});

    await userEvent.click(screen.getByRole('button', { name: 'emit-null' }));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));

    await expect(result).resolves.toBe('2024-01-02 03:04:05');
  });
});
