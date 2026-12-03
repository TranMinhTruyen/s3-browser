import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import SqlTabActionBar from '@/pages/sql/components/SqlTabActionBar';
import { REOPEN_ENCODINGS } from '@/pages/sql/utils/sqlFile';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/components/inputs/combobox/Combobox', () => ({ default: () => <div>picker</div> }));

function setup(props: Partial<React.ComponentProps<typeof SqlTabActionBar>> = {}) {
  const handlers = {
    onChangeSelectProfile: vi.fn(),
    onChangeSelectDatabase: vi.fn(),
    onClickConnect: vi.fn(),
    onClickExecute: vi.fn(),
    onClickCancel: vi.fn(),
    onClickOpen: vi.fn(async () => {}),
    onClickSave: vi.fn(async () => true),
    onClickSaveAs: vi.fn(async () => true),
    onSelectEncoding: vi.fn(),
    onSaveWithEncoding: vi.fn(),
  };
  renderWithProviders(
    <SqlTabActionBar
      isConnected={false}
      busy={false}
      selectedProfileId="p1"
      profileOptions={[]}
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

describe('SqlTabActionBar file controls', () => {
  it('puts Open, Save and the save menu before the profile picker, in that order', () => {
    setup();

    const names = screen.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent);
    expect(names.slice(0, 3)).toEqual(['Open SQL file (Ctrl+O)', 'Save (Ctrl+S)', 'More save options']);
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  it('Open and Save call their callbacks', async () => {
    const { onClickOpen, onClickSave, onClickSaveAs } = setup();

    await userEvent.click(screen.getByRole('button', { name: 'Open SQL file (Ctrl+O)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save (Ctrl+S)' }));

    expect(onClickOpen).toHaveBeenCalledTimes(1);
    expect(onClickSave).toHaveBeenCalledTimes(1);
    expect(onClickSaveAs).not.toHaveBeenCalled();
  });

  it('the save menu offers Save as that calls onClickSaveAs', async () => {
    const { onClickSaveAs, onClickSave } = setup();

    await userEvent.click(screen.getByRole('button', { name: 'More save options' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Save as (Ctrl+Shift+S)', hidden: true }));

    expect(onClickSaveAs).toHaveBeenCalledTimes(1);
    expect(onClickSave).not.toHaveBeenCalled();
  });

  it('a draft shows an enabled UTF-8 encoding button whose menu only has Save with encoding', async () => {
    setup({ fileEncoding: null, fileBom: true });

    const button = screen.getByRole('button', { name: 'Encoding: UTF-8' });
    expect(button).toHaveTextContent('UTF-8');
    expect(button).toBeEnabled();
    await userEvent.click(button);

    const items = await screen.findAllByRole('menuitem', { hidden: true });
    expect(screen.getByText('Save with encoding')).toBeInTheDocument();
    expect(screen.queryByText('Reopen with encoding')).not.toBeInTheDocument();
    expect(items.map(i => i.textContent)).toEqual([...REOPEN_ENCODINGS]);
    items.forEach(item => {
      expect(item.querySelector('svg.lucide-check')).toBeNull();
    });
  });

  it('a draft: choosing an item calls onSaveWithEncoding only', async () => {
    const { onSaveWithEncoding, onSelectEncoding } = setup({ fileEncoding: null });

    await userEvent.click(screen.getByRole('button', { name: 'Encoding: UTF-8' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'UTF-16LE', hidden: true }));

    expect(onSaveWithEncoding).toHaveBeenCalledTimes(1);
    expect(onSaveWithEncoding).toHaveBeenCalledWith('UTF-16LE');
    expect(onSelectEncoding).not.toHaveBeenCalled();
  });

  // jsdom không có layout nên Mantine đặt dropdown `display: none`; truy vấn kèm `hidden` để đọc DOM của menu.
  it('a file tab shows both sections with a tick on the current encoding only in the reopen section', async () => {
    setup({ fileEncoding: 'Shift_JIS' });

    const button = screen.getByRole('button', { name: 'Encoding: Shift_JIS' });
    expect(button).toBeEnabled();
    await userEvent.click(button);

    const items = await screen.findAllByRole('menuitem', { hidden: true });
    expect(screen.getByText('Reopen with encoding')).toBeInTheDocument();
    expect(screen.getByText('Save with encoding')).toBeInTheDocument();
    const n = REOPEN_ENCODINGS.length;
    expect(items.map(i => i.textContent)).toEqual([...REOPEN_ENCODINGS, ...REOPEN_ENCODINGS]);
    items.forEach((item, i) => {
      const ticked = item.querySelector('svg.lucide-check') !== null;
      expect(ticked).toBe(i < n && item.textContent === 'Shift_JIS');
    });
  });

  it('adds an encoding that is not in the list at the end of both sections', async () => {
    setup({ fileEncoding: 'windows-1251' });

    await userEvent.click(screen.getByRole('button', { name: 'Encoding: windows-1251' }));

    const items = await screen.findAllByRole('menuitem', { hidden: true });
    const n = REOPEN_ENCODINGS.length;
    expect(items).toHaveLength((n + 1) * 2);
    expect(items[n]).toHaveTextContent('windows-1251');
    expect(items[n].querySelector('svg.lucide-check')).toBeInTheDocument();
    expect(items[2 * n + 1]).toHaveTextContent('windows-1251');
    expect(items[2 * n + 1].querySelector('svg.lucide-check')).toBeNull();
    expect(within(items[0]).queryByText('windows-1251')).not.toBeInTheDocument();
  });

  it('shows "with BOM" in the button when the file has a BOM', () => {
    setup({ fileEncoding: 'UTF-8', fileBom: true });

    expect(screen.getByRole('button', { name: 'Encoding: UTF-8 with BOM' })).toHaveTextContent('UTF-8 with BOM');
  });

  it('reopen section calls onSelectEncoding, save section calls onSaveWithEncoding', async () => {
    const { onSelectEncoding, onSaveWithEncoding } = setup({ fileEncoding: 'UTF-8' });

    await userEvent.click(screen.getByRole('button', { name: 'Encoding: UTF-8' }));
    const reopenItems = await screen.findAllByRole('menuitem', { name: 'GBK', hidden: true });
    await userEvent.click(reopenItems[0]);

    expect(onSelectEncoding).toHaveBeenCalledTimes(1);
    expect(onSelectEncoding).toHaveBeenCalledWith('GBK');
    expect(onSaveWithEncoding).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Encoding: UTF-8' }));
    const saveItems = await screen.findAllByRole('menuitem', { name: 'GBK', hidden: true });
    await userEvent.click(saveItems[1]);

    expect(onSaveWithEncoding).toHaveBeenCalledTimes(1);
    expect(onSaveWithEncoding).toHaveBeenCalledWith('GBK');
    expect(onSelectEncoding).toHaveBeenCalledTimes(1);
  });
});
