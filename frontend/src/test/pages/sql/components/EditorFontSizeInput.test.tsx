import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SetSqlEditorFontSize } from '@wails/S3Browser/internal/handlers/settinghandler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';
import EditorFontSizeInput from '@/pages/sql/components/EditorFontSizeInput';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/settinghandler', () => ({ SetSqlEditorFontSize: vi.fn() }));

const NAME = 'Editor font size (8–32 px)';
const SIZES = ['8', '9', '10', '11', '12', '14', '16', '18', '20', '22', '24', '26', '28', '32'];

const callIPCMock = vi.mocked(callIPC);
const size = () => useSettingStore.getState().sqlEditorFontSize;
const saved = () => callIPCMock.mock.calls.filter(call => call[0] === SetSqlEditorFontSize).map(call => call[1]);
const box = () => screen.getByRole<HTMLInputElement>('combobox', { name: NAME });
// Dropdown của Mantine còn trong transition nên jsdom coi là ẩn.
const options = () => screen.queryAllByRole('option', { hidden: true });
const option = (name: string) => screen.findByRole('option', { name, hidden: true });

const setup = (sqlEditorFontSize = 0) => {
  useSettingStore.setState({ sqlEditorFontSize });
  renderWithProviders(<EditorFontSizeInput />);
  return userEvent.setup();
};

/** Xoá ô rồi gõ `text` như người dùng gõ đè. */
const typeOver = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.clear(box());
  if (text) await user.type(box(), text);
};

describe('EditorFontSizeInput (F5)', () => {
  beforeEach(() => {
    useSettingStore.getState().reset();
    callIPCMock.mockReset().mockResolvedValue(true);
  });

  afterEach(async () => {
    await act(async () => {});
    useSettingStore.getState().reset();
  });

  it.each([
    ['small', 0, '12'],
    ['medium', 0, '14'],
    ['large', 0, '17'],
    ['medium', 20, '20'],
  ] as const)('with the %s UI and saved size %i shows %s', (ui, stored, shown) => {
    useSettingStore.setState({ applied: { ...DEFAULT_SETTINGS, size: ui } });
    setup(stored);

    expect(box()).toHaveValue(shown);
  });

  it('is a numeric box with a tooltip', async () => {
    const user = setup();

    expect(box()).toHaveAttribute('inputmode', 'numeric');
    await user.hover(box());

    expect(await screen.findByRole('tooltip')).toHaveTextContent(NAME);
  });

  it('lists all 14 sizes, also after something was typed', async () => {
    const user = setup();

    await user.click(box());
    await option('32');
    expect(options().map(item => item.textContent)).toEqual(SIZES);

    await typeOver(user, '1');

    expect(options().map(item => item.textContent)).toEqual(SIZES);
  });

  it('applies a size picked from the list and saves it once', async () => {
    const user = setup();

    await user.click(box());
    await user.click(await option('18'));

    expect(size()).toBe(18);
    expect(box()).toHaveValue('18');
    await vi.waitFor(() => expect(saved()).toEqual([[18]]));
  });

  it('applies a size picked after typing in the box', async () => {
    const user = setup();

    await typeOver(user, '1');
    await user.click(await option('24'));

    expect(size()).toBe(24);
    expect(box()).toHaveValue('24');
  });

  it('applies the option reached with the arrow keys when Enter is pressed', async () => {
    const user = setup();

    await user.click(box());
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
    const active = document.getElementById(box().getAttribute('aria-activedescendant') ?? '');
    expect(active).not.toBeNull();
    const picked = active?.textContent as string;
    await user.keyboard('{Enter}');

    expect(size()).toBe(Number(picked));
    expect(box()).toHaveValue(picked);
  });

  it('writes nothing while the user is still typing', async () => {
    const user = setup();

    await typeOver(user, '13');

    expect(box()).toHaveValue('13');
    expect(size()).toBe(0);
  });

  it.each([
    ['13', 13],
    [' 13 ', 13],
    ['99', 32],
    ['4', 8],
  ])('typing %j then Enter gives %i px', async (text, expected) => {
    const user = setup();

    await typeOver(user, text);
    await user.keyboard('{Enter}');

    expect(size()).toBe(expected);
    expect(box()).toHaveValue(String(expected));
    await vi.waitFor(() => expect(saved()).toEqual([[expected]]));
  });

  it('applies the typed size when the box loses focus', async () => {
    const user = setup();

    await typeOver(user, '13');
    await user.tab();

    expect(size()).toBe(13);
    expect(box()).toHaveValue('13');
    await vi.waitFor(() => expect(saved()).toEqual([[13]]));
  });

  it('shows the limit again when the typed number is clamped to the size already in use', async () => {
    const user = setup(32);

    await typeOver(user, '99');
    await user.keyboard('{Enter}');

    expect(size()).toBe(32);
    expect(box()).toHaveValue('32');
    expect(saved()).toEqual([]);
  });

  it.each(['abc', '', '   ', '1.5', '-3', '12px', '1e1'])('goes back to the old size for %j + Enter', async text => {
    const user = setup(20);

    await typeOver(user, text);
    await user.keyboard('{Enter}');

    expect(box()).toHaveValue('20');
    expect(size()).toBe(20);
    expect(saved()).toEqual([]);
  });

  it.each(['abc', ''])('goes back to the old size for %j + blur', async text => {
    const user = setup(20);

    await typeOver(user, text);
    await user.tab();

    expect(box()).toHaveValue('20');
    expect(size()).toBe(20);
    expect(saved()).toEqual([]);
  });

  it('keeps the default (0) when the box is only visited or Enter is pressed', async () => {
    const user = setup();

    await user.click(box());
    await user.keyboard('{Enter}');
    await user.tab();

    expect(size()).toBe(0);
    expect(box()).toHaveValue('14');
    expect(saved()).toEqual([]);
  });

  it('drops the typed text on Escape, also after leaving the box', async () => {
    const user = setup(20);

    await typeOver(user, '13');
    await user.keyboard('{Escape}');
    expect(box()).toHaveValue('20');
    await user.tab();

    expect(box()).toHaveValue('20');
    expect(size()).toBe(20);
    expect(saved()).toEqual([]);
  });

  it('follows the step shortcuts, replacing text that is being typed', async () => {
    const user = setup();
    await typeOver(user, '2');

    act(() => useSettingStore.getState().changeSqlEditorFontSize(1));

    expect(box()).toHaveValue('15');
    await user.tab();
    expect(size()).toBe(15);
    expect(box()).toHaveValue('15');
  });

  it('follows the step shortcuts after a size was picked', async () => {
    const user = setup();
    await user.click(box());
    await user.click(await option('18'));

    act(() => useSettingStore.getState().changeSqlEditorFontSize(1));

    expect(box()).toHaveValue('19');
    await user.tab();
    expect(size()).toBe(19);
  });
});
