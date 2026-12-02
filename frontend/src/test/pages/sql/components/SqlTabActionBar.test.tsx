import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import SqlTabActionBar from '@/pages/sql/components/SqlTabActionBar';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const combo = vi.hoisted(() => ({ props: {} as Record<string, any> }));
vi.mock('@/components/inputs/combobox/Combobox', () => ({
  default: (props: Record<string, any>) => {
    combo.props = props;
    return (
      <button type="button" onClick={() => props.onChange('p2')}>
        {`picker:${props.value}`}
      </button>
    );
  },
}));

const options = [
  { name: 'One', value: 'p1' },
  { name: 'Two', value: 'p2' },
];

function setup(props: Partial<React.ComponentProps<typeof SqlTabActionBar>> = {}) {
  const handlers = {
    onChangeSelectProfile: vi.fn(),
    onChangeSelectDatabase: vi.fn(),
    onClickConnect: vi.fn(),
    onClickExecute: vi.fn(),
    onClickCancel: vi.fn(),
    onClickOpen: vi.fn(),
    onClickSave: vi.fn(),
    onClickSaveAs: vi.fn(),
    onSelectEncoding: vi.fn(),
    onSaveWithEncoding: vi.fn(),
  };
  renderWithProviders(
    <SqlTabActionBar
      isConnected={false}
      busy={false}
      selectedProfileId="p1"
      profileOptions={options}
      databaseOptions={null}
      selectedDatabase={null}
      running={false}
      fileEncoding={null}
      fileBom={false}
      {...handlers}
      {...props}
    />
  );
  return handlers;
}

describe('SqlTabActionBar', () => {
  it('passes the options, selected value and translated texts to the profile picker', () => {
    setup();
    expect(combo.props.data).toBe(options);
    expect(combo.props.value).toBe('p1');
    expect(combo.props.searchPlaceholder).toBe('Search profile');
    expect(combo.props.emptyText).toBe('No profiles found');
  });

  it('reports the chosen profile', async () => {
    const { onChangeSelectProfile } = setup();
    await userEvent.click(screen.getByText('picker:p1'));
    expect(onChangeSelectProfile).toHaveBeenCalledWith('p2');
  });

  it('shows no database picker without database options', () => {
    setup();
    expect(screen.getAllByRole('button', { name: /^picker:/ })).toHaveLength(1);
  });

  it('shows a database picker with its options, texts and change handler when database options are given', async () => {
    const databaseOptions = [{ name: 'app', value: 'app' }];
    const { onChangeSelectDatabase } = setup({ databaseOptions, selectedDatabase: 'app' });

    expect(combo.props.data).toBe(databaseOptions);
    expect(combo.props.value).toBe('app');
    expect(combo.props.searchPlaceholder).toBe('Search database');
    expect(combo.props.emptyText).toBe('No databases found');
    await userEvent.click(screen.getByText('picker:app'));
    expect(onChangeSelectDatabase).toHaveBeenCalledWith('p2');
  });

  it('connects and executes from the buttons when a profile is chosen and not connected', async () => {
    const { onClickConnect, onClickExecute } = setup();

    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));

    expect(onClickConnect).toHaveBeenCalledTimes(1);
    expect(onClickExecute).toHaveBeenCalledTimes(1);
  });

  it('disables Connect when already connected but keeps Run SQL enabled', () => {
    setup({ isConnected: true });
    expect(screen.getByRole('button', { name: 'Connect' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Run SQL' })).toBeEnabled();
  });

  it('disables both buttons when no profile is chosen', () => {
    setup({ selectedProfileId: null });
    expect(screen.getByRole('button', { name: 'Connect' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Run SQL' })).toBeDisabled();
  });

  it('while busy, disables Connect, shows its loader and ignores clicks', async () => {
    const { onClickConnect } = setup({ busy: true });
    const connect = screen.getByRole('button', { name: 'Connect' });
    expect(connect).toBeDisabled();
    expect(connect).toHaveAttribute('data-loading', 'true');
    await userEvent.click(connect);
    expect(onClickConnect).not.toHaveBeenCalled();
  });

  it('while busy and already connected, disables Connect without a loader', () => {
    setup({ busy: true, isConnected: true });
    const connect = screen.getByRole('button', { name: 'Connect' });
    expect(connect).toBeDisabled();
    expect(connect).not.toHaveAttribute('data-loading');
  });

  it('while busy, disables Run SQL', () => {
    setup({ busy: true });
    expect(screen.getByRole('button', { name: 'Run SQL' })).toBeDisabled();
  });

  it('enables Connect without a loader when not busy', () => {
    setup();
    const connect = screen.getByRole('button', { name: 'Connect' });
    expect(connect).toBeEnabled();
    expect(connect).not.toHaveAttribute('data-loading');
  });

  describe('cancel', () => {
    it('shows no Cancel button when nothing runs', () => {
      setup();
      expect(screen.queryByRole('button', { name: 'Cancel execution' })).not.toBeInTheDocument();
    });

    it('while running, disables Run SQL and shows Cancel that calls onClickCancel', async () => {
      const { onClickCancel, onClickExecute } = setup({ running: true });

      expect(screen.getByRole('button', { name: 'Run SQL' })).toBeDisabled();
      await userEvent.click(screen.getByRole('button', { name: 'Cancel execution' }));

      expect(onClickCancel).toHaveBeenCalledTimes(1);
      expect(onClickExecute).not.toHaveBeenCalled();
    });
  });
});
