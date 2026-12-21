import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useModalStackStore } from '@/common/stores/modalStackStore';
import SqlFileChoiceModal from '@/pages/sql/modals/fileChoice/SqlFileChoiceModal';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const flush = () => act(async () => {});
const modalSize = () =>
  (screen.getByRole('dialog').closest('[style*="--modal-size"]') as HTMLElement | null)?.style.getPropertyValue(
    '--modal-size'
  ) ?? '';

/** Mở modal; trả về promise kết quả trong object để `await` không chờ người dùng chọn. */
async function open() {
  renderWithProviders(<div />);
  let result!: Promise<string | null>;
  act(() => {
    result = SqlFileChoiceModal.show({ message: 'Save a.sql?', primaryLabel: 'Save', secondaryLabel: "Don't save" });
  });
  await flush();
  return { result };
}

describe('SqlFileChoiceModal', () => {
  beforeEach(() => {
    useModalStackStore.getState().reset();
  });

  it('shows the message and the three buttons with the given labels', async () => {
    await open();

    expect(screen.getByText('Warning')).toBeInTheDocument();
    expect(screen.getByText('Save a.sql?')).toBeInTheDocument();
    const footer = screen.getByRole('button', { name: 'Cancel' }).parentElement as HTMLElement;
    expect(Array.from(footer.querySelectorAll('button')).map(b => b.textContent)).toEqual([
      'Cancel',
      "Don't save",
      'Save',
    ]);
  });

  it('names the dialog after its title', async () => {
    await open();

    expect(screen.getByRole('dialog', { name: 'Warning' })).toBeInTheDocument();
  });

  it('uses the large size by default and the given size when passed', async () => {
    await open();
    expect(modalSize()).toBe('var(--modal-size-lg)');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    act(() => {
      void SqlFileChoiceModal.show({ message: 'x', primaryLabel: 'Save', secondaryLabel: 'No', size: 'sm' });
    });
    await flush();
    expect(modalSize()).not.toBe('var(--modal-size-lg)');
  });

  it.each([
    ['Save', 'primary'],
    ["Don't save", 'secondary'],
    ['Cancel', 'cancel'],
    ['Close', 'cancel'],
  ])('button %s resolves %s', async (name, expected) => {
    const { result } = await open();

    await userEvent.click(screen.getByRole('button', { name }));

    await expect(result).resolves.toBe(expected);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('resolves cancel on Escape', async () => {
    const { result } = await open();

    await userEvent.keyboard('{Escape}');

    await expect(result).resolves.toBe('cancel');
  });
});
