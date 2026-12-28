import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useModalStackStore } from '@/common/stores/modalStackStore';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import { fillsByName } from '@/test/_helpers/buttonFill';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const flush = () => act(async () => {});

describe('ConfirmModal', () => {
  beforeEach(() => {
    useModalStackStore.getState().reset();
  });

  it('shows the info title and the message with substituted params, resolving true on OK', async () => {
    renderWithProviders(<div />);
    let result: Promise<boolean | null> | undefined;
    act(() => {
      result = ConfirmModal.show({ type: 'info', confirmCode: 'C000006', params: { object: 'dir' } });
    });
    await flush();

    expect(screen.getByText('Info')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Please confirm that you want to delete folder [dir] and ALL of its contents? This action cannot be undone.'
      )
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'OK' }));

    await expect(result).resolves.toBe(true);
  });

  it('names the dialog after its title', async () => {
    renderWithProviders(<div />);
    act(() => {
      ConfirmModal.show({ type: 'info', confirmCode: 'C000006', params: { object: 'dir' } });
    });
    await flush();

    expect(screen.getByRole('dialog', { name: 'Info' })).toBeInTheDocument();
  });

  it('resolves null when closed with the X button', async () => {
    renderWithProviders(<div />);
    let result: Promise<boolean | null> | undefined;
    act(() => {
      result = ConfirmModal.show({ type: 'info', confirmCode: 'C000006', params: { object: 'dir' } });
    });
    await flush();

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    await expect(result).resolves.toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('puts Cancel on the left and OK on the right of a non-wrapping footer', async () => {
    renderWithProviders(<div />);
    act(() => {
      ConfirmModal.show({ type: 'info', confirmCode: 'C000006', params: { object: 'dir' } });
    });
    await flush();

    const footer = screen.getByRole('button', { name: 'Cancel' }).parentElement as HTMLElement;
    expect(footer.style.getPropertyValue('--group-wrap')).toBe('nowrap');
    expect(footer.style.getPropertyValue('--group-justify')).toBe('space-between');
    expect(Array.from(footer.querySelectorAll('button')).map(b => b.textContent)).toEqual(['Cancel', 'OK']);
  });

  it('shows the warning title and resolves false on Cancel', async () => {
    renderWithProviders(<div />);
    let result: Promise<boolean | null> | undefined;
    act(() => {
      result = ConfirmModal.show({ type: 'warning', confirmCode: 'C000003' });
    });
    await flush();

    expect(screen.getByText('Warning')).toBeInTheDocument();
    expect(screen.queryByText('Info')).not.toBeInTheDocument();
    expect(screen.getByText('Please disconnect before action!')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await expect(result).resolves.toBe(false);
  });

  it.each([
    ['without danger', { confirmCode: 'C000001' }, 'red', 'green'],
    ['with danger false', { confirmCode: 'C000001', danger: false }, 'red', 'green'],
    ['for the disconnect warning C000003', { confirmCode: 'C000003' }, 'red', 'green'],
    ['with danger', { confirmCode: 'C000002', danger: true }, 'gray', 'red'],
  ])('SP-22 F7: fills Cancel and OK %s', async (_n, props, cancel, ok) => {
    renderWithProviders(<div />);
    act(() => {
      void ConfirmModal.show({ type: 'warning', ...props });
    });
    await flush();

    expect(fillsByName('Cancel', 'OK')).toEqual({ Cancel: cancel, OK: ok });
  });

  it.each([
    ['C000001', 'OK', true],
    ['C000001', 'Cancel', false],
    ['C000012', 'OK', true],
    ['C000012', 'Cancel', false],
  ])('RG-F7-02: %s resolves on %s with %s', async (confirmCode, name, expected) => {
    renderWithProviders(<div />);
    let result: Promise<boolean | null> | undefined;
    act(() => {
      result = ConfirmModal.show({ type: 'info', confirmCode });
    });
    await flush();

    await userEvent.click(screen.getByRole('button', { name }));

    await expect(result).resolves.toBe(expected);
  });
});
