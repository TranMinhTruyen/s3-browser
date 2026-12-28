import { Modal } from '@mantine/core';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import ModalHeader from '@/components/modals/header/ModalHeader';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

type Props = {
  title?: string;
  icon?: ReactNode;
  closeDisabled?: boolean;
  hideClose?: boolean;
};

function renderHeader({ title = 'Profile details', icon, closeDisabled, hideClose }: Props = {}) {
  const onClose = vi.fn();
  renderWithProviders(
    <Modal.Root opened onClose={vi.fn()}>
      <Modal.Overlay />
      <Modal.Content>
        <ModalHeader title={title} icon={icon} onClose={onClose} closeDisabled={closeDisabled} hideClose={hideClose} />
      </Modal.Content>
    </Modal.Root>
  );
  return onClose;
}

describe('ModalHeader', () => {
  it('renders its title without an icon', async () => {
    renderHeader();

    expect(await screen.findByRole('dialog', { name: 'Profile details' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Profile details' })).toBeInTheDocument();
    expect(screen.queryByLabelText('title icon')).not.toBeInTheDocument();
  });

  it('renders an optional icon beside its title', async () => {
    renderHeader({ icon: <span aria-label="title icon">P</span> });

    expect(await screen.findByRole('heading', { name: 'Profile details' })).toBeInTheDocument();
    expect(screen.getByLabelText('title icon')).toBeInTheDocument();
  });

  it('names the dialog after its title, without the icon', async () => {
    renderHeader({ icon: <span aria-label="title icon">P</span> });

    expect(await screen.findByRole('dialog', { name: 'Profile details' })).toBeInTheDocument();
  });

  it('disables the close button while an operation is running', async () => {
    const onClose = renderHeader({ closeDisabled: true });
    const closeButton = await screen.findByRole('button', { name: 'Close' });

    expect(closeButton).toBeDisabled();
    await userEvent.click(closeButton);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps the title but hides the close button when requested', async () => {
    renderHeader({ hideClose: true });

    expect(await screen.findByRole('heading', { name: 'Profile details' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
  });

  it('calls onClose once when the close button is clicked', async () => {
    const onClose = renderHeader();

    await userEvent.click(await screen.findByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows the full long title in a tooltip after it is truncated', async () => {
    const title = 'X'.repeat(200);
    renderHeader({ title });
    const heading = await screen.findByRole('heading', { name: title });
    const text = heading.querySelector('[data-truncate="end"]') as HTMLElement;
    Object.defineProperties(text, {
      scrollWidth: { configurable: true, value: 300 },
      clientWidth: { configurable: true, value: 100 },
    });

    await userEvent.hover(text);

    await waitFor(() => expect(screen.getAllByText(title)).toHaveLength(2));
  });
});
