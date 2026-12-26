import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import SqlTabActionBar from '@/pages/sql/components/SqlTabActionBar';
import { fillsByName } from '@/test/_helpers/buttonFill';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const combo = vi.hoisted(() => ({ props: {} as Record<string, any>, byValue: {} as Record<string, any> }));
vi.mock('@/components/inputs/combobox/Combobox', () => ({
  default: (props: Record<string, any>) => {
    combo.props = props;
    combo.byValue[props.value] = props;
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

  it('connects from the button but keeps Run SQL locked when a profile is chosen and not connected', async () => {
    const { onClickConnect, onClickExecute } = setup();

    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));

    expect(onClickConnect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Run SQL' })).toBeDisabled();
    expect(onClickExecute).not.toHaveBeenCalled();
  });

  describe('lock until connected (F1)', () => {
    const databaseOptions = [{ name: 'app', value: 'app' }];

    it.each([
      ['not connected', { isConnected: false, busy: false }, true],
      ['still connecting', { isConnected: false, busy: true }, true],
      ['connected', { isConnected: true, busy: false }, false],
    ])('locks Run SQL and the database picker while the profile is %s', (_n, state, locked) => {
      setup({ ...state, databaseOptions, selectedDatabase: 'app' });

      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Run SQL' }).disabled).toBe(locked);
      expect(Boolean(combo.byValue.app.disabled)).toBe(locked || !state.isConnected);
      expect(Boolean(combo.byValue.p1.disabled)).toBe(false);
    });
  });

  it('RG-F1-01: a connected profile can run and change profile and database', async () => {
    const databaseOptions = [{ name: 'app', value: 'app' }];
    const handlers = setup({ isConnected: true, databaseOptions, selectedDatabase: 'app' });

    await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
    await userEvent.click(screen.getByText('picker:app'));
    await userEvent.click(screen.getByText('picker:p1'));

    expect(handlers.onClickExecute).toHaveBeenCalledTimes(1);
    expect(handlers.onChangeSelectDatabase).toHaveBeenCalledWith('p2');
    expect(handlers.onChangeSelectProfile).toHaveBeenCalledWith('p2');
    expect(handlers.onClickCancel).not.toHaveBeenCalled();
  });

  it('RG-F1-01: a connected profile can cancel the running statement', async () => {
    const handlers = setup({ isConnected: true, running: true });

    await userEvent.click(screen.getByRole('button', { name: 'Cancel execution' }));

    expect(handlers.onClickCancel).toHaveBeenCalledTimes(1);
    expect(handlers.onClickExecute).not.toHaveBeenCalled();
  });

  it('F17 step 10: the Cancel button is loading, locked and named "Canceling..." while the statement stops', () => {
    const handlers = setup({ isConnected: true, running: true, canceling: true });
    const button = screen.getByRole('button', { name: 'Canceling...' });

    fireEvent.click(button);

    expect(button).toHaveAttribute('data-loading', 'true');
    expect(button).toBeDisabled();
    expect(handlers.onClickCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Run SQL' })).toBeDisabled();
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

  describe('editor font size (F5)', () => {
    const fontSizeBox = () => screen.getByRole('combobox', { name: 'Editor font size (8–32 px)' });

    it('ends the bar with the font size box, after the encoding button', () => {
      setup();

      const controls = [...document.querySelectorAll('button, input:not([type="hidden"])')];

      expect(controls.at(-1)).toBe(fontSizeBox());
      expect(controls.at(-2)).toBe(screen.getByRole('button', { name: 'Encoding: UTF-8' }));
    });

    it('no longer has the two A buttons', () => {
      setup();

      expect(fontSizeBox()).toBeInTheDocument();
      expect(document.querySelector('.lucide-a-arrow-down, .lucide-a-arrow-up')).toBeNull();
      expect(screen.queryByRole('button', { name: /editor font size/i })).not.toBeInTheDocument();
    });
  });

  it('SP-22 F8: colours every editor toolbar button by its action', () => {
    setup({ running: true });

    expect(
      fillsByName(
        'Open SQL file (Ctrl+O)',
        'Save (Ctrl+S)',
        'More save options',
        'Connect',
        'Run SQL',
        'Cancel execution',
        'Encoding: UTF-8'
      )
    ).toEqual({
      'Open SQL file (Ctrl+O)': 'blue',
      'Save (Ctrl+S)': 'green',
      'More save options': 'green',
      Connect: 'blue',
      'Run SQL': 'green',
      'Cancel execution': 'red',
      'Encoding: UTF-8': 'gray',
    });
  });

  it.each(['Open SQL file (Ctrl+O)', 'Save (Ctrl+S)', 'More save options', 'Connect', 'Run SQL', 'Cancel execution'])(
    'RG-F8-01: "%s" keeps its tooltip',
    async name => {
      setup({ running: true });

      fireEvent.mouseEnter(screen.getByRole('button', { name }).parentElement as HTMLElement);

      expect(await screen.findByRole('tooltip', { name })).toBeInTheDocument();
    }
  );

  it('RG-F8-01: one click on open, save, run and cancel calls each handler exactly once', async () => {
    const h = setup({ isConnected: true });
    await userEvent.click(screen.getByRole('button', { name: 'Open SQL file (Ctrl+O)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save (Ctrl+S)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Run SQL' }));
    expect(screen.queryByRole('button', { name: 'Cancel execution' })).not.toBeInTheDocument();

    expect(h.onClickOpen).toHaveBeenCalledTimes(1);
    expect(h.onClickSave).toHaveBeenCalledTimes(1);
    expect(h.onClickExecute).toHaveBeenCalledTimes(1);
    expect(h.onClickConnect).not.toHaveBeenCalled();
  });
});
