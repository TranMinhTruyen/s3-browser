import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TabActionBar from '@/pages/s3/components/TabActionBar';
import { useTabListStore } from '@/pages/s3/stores/tabListStore';
import { fillsByName } from '@/test/_helpers/buttonFill';
import { hoverCutText } from '@/test/_helpers/cutText';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const TAB = 't1';
const menu = vi.fn();

const handlers = () => ({
  onChangeSelectProfile: vi.fn(),
  onClickConnect: vi.fn(),
  onClickRefresh: vi.fn(),
  onSearch: vi.fn(),
  onClearSearch: vi.fn(),
  onClickUpload: vi.fn(),
  onClickCreateBucket: vi.fn(),
  onClickBack: vi.fn(),
});

type Props = Partial<React.ComponentProps<typeof TabActionBar>>;

const setTab = (patch: Record<string, unknown> = {}) =>
  useTabListStore.setState({
    activeTab: TAB,
    tabList: {
      [TAB]: { currentView: 'objectList', prefix: '', selectionItem: {}, deletingItems: {}, ...patch } as never,
    },
  });

function setup(props: Props = {}) {
  const h = handlers();
  renderWithProviders(
    <TabActionBar
      tabId={TAB}
      currentView="objectList"
      isConnected
      isAnonymous={false}
      selectedProfileId="p1"
      profileOptions={[{ name: 'Prof', value: 'p1' }]}
      prefix=""
      keyword=""
      searchContext="ctx"
      objectListRef={{ current: { onClickMenuButton: menu } as never }}
      {...h}
      {...props}
    />
  );
  return { h, user: userEvent.setup() };
}
const btn = (name: string) => screen.getByRole('button', { name });
const queryBtn = (name: string) => screen.queryByRole('button', { name });

describe('TabActionBar', () => {
  beforeEach(() => {
    useTabListStore.getState().reset();
    setTab();
    menu.mockResolvedValue(undefined);
  });

  it('calls back for connect, refresh, upload and back', async () => {
    const { h, user } = setup();
    await user.click(btn('Upload files'));
    await user.click(btn('Refresh object list'));
    await user.click(btn('Back to bucket'));
    expect(h.onClickUpload).toHaveBeenCalledTimes(1);
    expect(h.onClickRefresh).toHaveBeenCalledTimes(1);
    expect(h.onClickBack).toHaveBeenCalledTimes(1);
    expect(h.onClickConnect).not.toHaveBeenCalled();
  });

  it('connects when disconnected with a profile selected', async () => {
    const { h, user } = setup({ isConnected: false });
    await user.click(btn('Connect'));
    expect(h.onClickConnect).toHaveBeenCalledTimes(1);
  });

  it('disables connect once connected and without a profile', () => {
    setup({ isConnected: true });
    expect(btn('Connect')).toBeDisabled();
  });

  it('disables connect without a profile', () => {
    setup({ isConnected: false, selectedProfileId: null });
    expect(btn('Connect')).toBeDisabled();
  });

  it('disables refresh, search and upload while disconnected', () => {
    setup({ isConnected: false });
    expect(btn('Refresh object list')).toBeDisabled();
    expect(btn('Upload files')).toBeDisabled();
    expect(screen.getByRole('searchbox')).toBeDisabled();
  });

  it('labels refresh and the search placeholder for the bucket list', () => {
    setup({ currentView: 'bucketList' });
    expect(btn('Refresh bucket list')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search by name')).toBeInTheDocument();
  });

  describe('create bucket button', () => {
    it('is shown in the bucket list and reports the click', async () => {
      const { h, user } = setup({ currentView: 'bucketList' });
      await user.click(btn('Create bucket'));
      expect(h.onClickCreateBucket).toHaveBeenCalledTimes(1);
    });

    it('is not shown in the object list', () => {
      setup({ currentView: 'objectList' });
      expect(queryBtn('Create bucket')).not.toBeInTheDocument();
    });

    it('is not shown for an anonymous connection', () => {
      setup({ currentView: 'bucketList', isAnonymous: true });
      expect(queryBtn('Create bucket')).not.toBeInTheDocument();
    });

    it('is disabled until connected', async () => {
      const { h, user } = setup({ currentView: 'bucketList', isConnected: false });
      expect(btn('Create bucket')).toBeDisabled();
      await user.click(btn('Create bucket'));
      expect(h.onClickCreateBucket).not.toHaveBeenCalled();
    });
  });

  it('labels the search placeholder for the object list', () => {
    setup();
    expect(screen.getByPlaceholderText('Search by key')).toBeInTheDocument();
  });

  it('shows neither back nor selection actions in the bucket list', () => {
    setTab({ selectionItem: { a: true } });
    setup({ currentView: 'bucketList' });
    expect(queryBtn('Back to bucket')).not.toBeInTheDocument();
    expect(queryBtn('Clear selected')).not.toBeInTheDocument();
  });

  it('goes back to the parent folder inside a folder', () => {
    setup({ prefix: 'a/' });
    expect(btn('Back to parent folder')).toBeInTheDocument();
    expect(queryBtn('Back to bucket')).not.toBeInTheDocument();
  });

  it('reports the profile chosen in the picker', async () => {
    const { h, user } = setup();
    await user.click(screen.getAllByRole('button').find(b => b.getAttribute('aria-haspopup') === 'listbox')!);
    await user.click(await screen.findByRole('option', { name: 'Prof', hidden: true }));
    expect(h.onChangeSelectProfile).toHaveBeenCalledWith('p1');
  });

  it('SP-22 layout F2: shows the whole name of the chosen profile in a tooltip when it is cut', async () => {
    const name = 'a-very-long-connection-profile-name-that-does-not-fit-in-the-picker';
    setup({ profileOptions: [{ name, value: 'p1' }] });

    // Danh sách thả xuống cũng chứa tên: chỉ lấy chữ đang hiện trong ô chọn.
    const tooltip = await hoverCutText(screen.getByText(name, { selector: 'button p' }));

    expect(tooltip).toHaveTextContent(name);
  });

  it('lets the profile picker be searched and shows an empty message when nothing matches', async () => {
    const { user } = setup();
    await user.click(screen.getAllByRole('button').find(b => b.getAttribute('aria-haspopup') === 'listbox')!);
    fireEvent.change(await screen.findByPlaceholderText('Search profile'), { target: { value: 'zzz' } });
    expect(screen.queryByRole('option', { name: 'Prof', hidden: true })).not.toBeInTheDocument();
    expect(screen.getByText('No profiles found')).toBeInTheDocument();
  });

  it('reports a submitted keyword and clears the search', async () => {
    const { h, user } = setup({ keyword: 'abc' });
    const input = screen.getByRole('searchbox');
    expect(input).toHaveValue('abc');
    await user.clear(input);
    await user.type(input, 'xyz{Enter}');
    expect(h.onSearch).toHaveBeenCalledWith('xyz');
    await user.click(btn('Clear search'));
    expect(h.onClearSearch).toHaveBeenCalled();
  });

  describe('selection actions', () => {
    it('are hidden without a selection', () => {
      setup();
      expect(queryBtn('Clear selected')).not.toBeInTheDocument();
      expect(queryBtn('Download selected')).not.toBeInTheDocument();
      expect(queryBtn('Delete selected')).not.toBeInTheDocument();
    });

    it('are hidden when the tab is not in the store', () => {
      useTabListStore.setState({ tabList: {} });
      setup();
      expect(queryBtn('Delete selected')).not.toBeInTheDocument();
    });

    it('clear the selection', async () => {
      setTab({ selectionItem: { a: true, b: true } });
      const { user } = setup();
      await user.click(btn('Clear selected'));
      expect(useTabListStore.getState().tabList[TAB].selectionItem).toEqual({});
    });

    it.each([
      ['Download selected', 'download'],
      ['Delete selected', 'delete'],
    ])('"%s" runs the %s menu action on the selected keys', async (name, action) => {
      setTab({ selectionItem: { a: true, b: true } });
      const { user } = setup();
      await user.click(btn(name));
      expect(menu).toHaveBeenCalledExactlyOnceWith(['a', 'b'], action);
    });

    it('do not fail when the object list is not mounted', async () => {
      setTab({ selectionItem: { a: true } });
      const { user } = setup({ objectListRef: { current: null } });
      await user.click(btn('Download selected'));
      await user.click(btn('Delete selected'));
      expect(menu).not.toHaveBeenCalled();
    });

    it('disable clear and download but not delete while a selected item is being deleted', () => {
      setTab({ selectionItem: { a: true, b: true }, deletingItems: { b: true } });
      setup();
      expect(btn('Clear selected')).toBeDisabled();
      expect(btn('Download selected')).toBeDisabled();
      expect(btn('Delete selected')).toBeEnabled();
    });

    it.each(['constructor', 'toString'])('stay enabled for the selected inherited key "%s"', key => {
      setTab({ selectionItem: { [key]: true }, deletingItems: {} });
      setup();
      expect(btn('Clear selected')).toBeEnabled();
      expect(btn('Download selected')).toBeEnabled();
    });

    it('stay enabled when only other items are being deleted', () => {
      setTab({ selectionItem: { a: true }, deletingItems: { z: true } });
      setup();
      expect(btn('Clear selected')).toBeEnabled();
    });
  });

  it('SP-22 F8: colours every object list button by its action', () => {
    setTab({ selectionItem: { a: true } });
    setup();

    expect(
      fillsByName(
        'Connect',
        'Refresh object list',
        'Search',
        'Upload files',
        'Back to bucket',
        'Clear selected',
        'Download selected',
        'Delete selected'
      )
    ).toEqual({
      Connect: 'blue',
      'Refresh object list': 'blue',
      Search: 'gray',
      'Upload files': 'blue',
      'Back to bucket': 'gray',
      'Clear selected': 'gray',
      'Download selected': 'blue',
      'Delete selected': 'red',
    });
  });

  it('SP-22 F8: colours the bucket list create and refresh buttons blue', () => {
    setTab({ currentView: 'bucketList' });
    setup({ currentView: 'bucketList' });

    expect(fillsByName('Refresh bucket list', 'Create bucket')).toEqual({
      'Refresh bucket list': 'blue',
      'Create bucket': 'blue',
    });
  });

  it.each([
    'Connect',
    'Refresh object list',
    'Upload files',
    'Back to bucket',
    'Clear selected',
    'Download selected',
    'Delete selected',
  ])('RG-F8-01: "%s" keeps its tooltip', async name => {
    setTab({ selectionItem: { a: true } });
    setup({ isConnected: name !== 'Connect' });

    fireEvent.mouseEnter(btn(name).parentElement as HTMLElement);

    expect(await screen.findByRole('tooltip', { name })).toBeInTheDocument();
  });

  it('RG-F8-01: one click on each selection button calls its action exactly once', async () => {
    setTab({ selectionItem: { a: true } });
    const { user } = setup();

    await user.click(btn('Download selected'));
    await user.click(btn('Delete selected'));

    expect(menu.mock.calls.slice(-2)).toEqual([
      [['a'], 'download'],
      [['a'], 'delete'],
    ]);
  });
});
