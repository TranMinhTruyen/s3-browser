import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE_COLOR } from '@/components/modals/modalColors';
import ConnectionProfileItem, { CARD_HEIGHT } from '@/pages/s3/navbar/ConnectionProfileItem';
import { type ConnectionProfile, useProfileStore } from '@/pages/s3/stores/profileStore';
import { hoverCutText } from '@/test/_helpers/cutText';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { declared, styleRules } from '@/test/_helpers/styleRules';

// getAuthType chạy một lần mỗi lần render item có hồ sơ, nên có thể dùng để đếm số lần render item.
const renders = vi.hoisted(() => ({ count: vi.fn() }));
vi.mock('@/pages/s3/utils/authUtils', async importActual => {
  const actual = await importActual<typeof import('@/pages/s3/utils/authUtils')>();
  return {
    ...actual,
    getAuthType: (p: Parameters<typeof actual.getAuthType>[0] & { id?: string }) => {
      renders.count(p.id);
      return actual.getAuthType(p);
    },
  };
});

const scheme = vi.hoisted(() => ({ value: 'light' as 'light' | 'dark' }));
vi.mock('@mantine/core', async importActual => {
  const actual = await importActual<typeof import('@mantine/core')>();
  return { ...actual, useComputedColorScheme: () => scheme.value };
});

const onConnect = vi.fn();

const baseProfile = { id: 'p1', name: 'My S3', provider: 'aws', color: '#d0ebff', isConnected: false };

function seed(profile: Partial<ConnectionProfile> = {}, id = 'p1') {
  useProfileStore.setState({ connectionProfiles: { [id]: { ...baseProfile, id, ...profile } as ConnectionProfile } });
}

function renderItem(profile: Partial<ConnectionProfile> = {}, connecting = false) {
  seed(profile);
  return renderWithProviders(<ConnectionProfileItem profileKey="p1" connecting={connecting} onConnect={onConnect} />);
}

const card = () => screen.getByText('My S3').closest<HTMLElement>('.mantine-Card-root')!;
const section = () => card().querySelector<HTMLElement>('.mantine-Card-section')!;

describe('ConnectionProfileItem', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    scheme.value = 'light';
    useProfileStore.setState({ connectionProfiles: {} });
  });

  describe('display', () => {
    it('shows the name and provider', () => {
      renderItem();

      expect(screen.getByText('My S3')).toBeInTheDocument();
      expect(screen.getByText('aws')).toBeInTheDocument();
    });

    it('renders nothing when the profile does not exist', () => {
      useProfileStore.setState({ connectionProfiles: {} });
      const { container } = renderWithProviders(
        <ConnectionProfileItem profileKey="gone" connecting={false} onConnect={onConnect} />
      );

      expect(container.querySelector('.mantine-Card-root')).not.toBeInTheDocument();
    });

    it('fills the height of its sized row and exposes its key for the shared context menu', () => {
      renderItem();

      expect(CARD_HEIGHT).toBe(68);
      expect(card()).toHaveAttribute('data-profile-key', 'p1');
      expect(card()).toHaveStyle({ height: '100%' });
    });

    it('does not mount a menu of its own', () => {
      renderItem();

      fireEvent.contextMenu(card());

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
    });

    it('shows the authentication method badge, static for a profile saved before auth types existed', () => {
      renderItem();

      expect(screen.getByText('Access key')).toBeInTheDocument();
    });

    it('shows the label of the profile authentication method', () => {
      renderItem({ authType: 'assumeRole' });

      expect(screen.getByText('Assume role')).toBeInTheDocument();
      expect(screen.queryByText('Access key')).not.toBeInTheDocument();
    });

    it.each([
      ['light color', '#ffffff', 'var(--ds-ink)'],
      ['dark color', '#000000', 'var(--ds-ink)'],
      ['no color', undefined, 'var(--ds-ink)'],
    ])('uses the design ink text color for %s', (_n, color, expected) => {
      renderItem({ color });

      expect(card().style.color).toBe(expected);
    });

    it('keeps the card body neutral and only passes the profile color as --profile-color', () => {
      renderItem({ color: '#ff0000' });
      const body = card().querySelectorAll<HTMLElement>('.mantine-Card-section')[1];
      expect(body.style.backgroundColor).toBe('');
      expect(card().style.backgroundColor).toBe('');
      expect(card().style.getPropertyValue('--profile-color')).toBe('#ff0000');
    });

    it('draws a default border on the right of the status cell', () => {
      renderItem();

      expect(section().style.borderRight).toContain('1px solid');
      expect(section().getAttribute('style')).toContain('var(--mantine-color-default-border)');
    });

    describe('profile color', () => {
      it.each([
        ['the profile color', '#ff0000', '#ff0000'],
        ['the default color when empty', '', DEFAULT_PROFILE_COLOR],
        ['the default color when missing', undefined, DEFAULT_PROFILE_COLOR],
      ])('exposes %s as --profile-color for the left stripe', (_n, color, expected) => {
        renderItem({ color });

        expect(card().style.getPropertyValue('--profile-color')).toBe(expected);
      });

      it.each(['light', 'dark'] as const)('keeps the card neutral and the text on theme tokens in %s mode', mode => {
        scheme.value = mode;
        renderItem({ color: '#ff0000' });

        expect(card().style.backgroundColor).not.toContain('#ff0000');
        expect(card().style.backgroundColor).not.toContain('rgb(255, 0, 0)');
        expect(section().style.backgroundColor).not.toContain('#ff0000');
        expect(card().style.color).not.toBe('var(--mantine-color-black)');
        expect(card().style.color).not.toBe('var(--mantine-color-white)');
      });
    });

    it('shows a green cable when connected and a red unplug when not', () => {
      const { unmount } = renderItem({ isConnected: true });
      expect(section().style.backgroundColor).toBe('var(--mantine-color-green-light)');
      expect(section().style.color).toBe('var(--mantine-color-green-light-color)');
      expect(card().querySelector('.lucide-cable')).toBeInTheDocument();
      unmount();

      renderItem({ isConnected: false });
      expect(section().style.backgroundColor).toBe('var(--mantine-color-red-light)');
      expect(section().style.color).toBe('var(--mantine-color-red-light-color)');
      expect(card().querySelector('.lucide-unplug')).toBeInTheDocument();
    });

    it('shows a spinner instead of the status icon while connecting', () => {
      renderItem({ isConnected: false }, true);

      expect(card().querySelector('.mantine-Loader-root')).toBeInTheDocument();
      expect(card().querySelector('.lucide-unplug')).not.toBeInTheDocument();
      expect(card().querySelector('.lucide-cable')).not.toBeInTheDocument();
    });

    it('shows no spinner when not connecting', () => {
      renderItem();

      expect(card().querySelector('.mantine-Loader-root')).not.toBeInTheDocument();
    });
  });

  describe('cut text (SP-22 layout F2)', () => {
    const longName = 'a-very-long-connection-profile-name-that-does-not-fit-in-the-navbar';
    const longProvider = 'a-very-long-s3-compatible-provider-name';

    it.each([
      ['name', longName],
      ['provider', longProvider],
    ])('shows the whole %s in a tooltip when it is cut', async (_field, text) => {
      renderItem({ name: longName, provider: longProvider });
      const tooltip = await hoverCutText(screen.getByText(text));

      expect(tooltip).toHaveTextContent(text);
    });

    it.each([
      [undefined, 'Access key'],
      ['assumeRole', 'Assume role'],
    ] as const)('gives the auth badge of auth type %s its whole label as a native tooltip', (authType, label) => {
      renderItem({ authType });

      expect(screen.getByTitle(label)).toHaveTextContent(label);
    });
  });

  describe('interaction', () => {
    it('connects with its key on double click', () => {
      renderItem();

      fireEvent.doubleClick(card());

      expect(onConnect).toHaveBeenCalledWith('p1');
    });
  });

  // SP-22 F4 bước 1 (UI-1): vạch màu không còn là phần tử, để ô trạng thái là con đầu của Card (hết khe trắng).
  describe('profile card without a stripe element (F4)', () => {
    it.each([
      ['connected', true],
      ['disconnected', false],
    ])('has the status cell as the first child of a %s card and keeps --profile-color', (_n, isConnected) => {
      renderItem({ isConnected, color: '#ff0000' });

      expect(card().firstElementChild).toBe(section());
      expect(card().children).toHaveLength(2);
      expect(card().style.getPropertyValue('--profile-color')).toBe('#ff0000');
    });

    it('draws the left stripe with the ::before of the card', () => {
      renderItem({ color: '#ff0000' });
      const before = styleRules(s =>
        Array.from(card().classList).some(name => s === `.${name}::before` || s === `.${name}:before`)
      );

      expect(declared(before, 'content')).toBe('""');
      expect(declared(before, 'position')).toBe('absolute');
      expect(declared(before, 'width')).toBe('0.25rem');
      expect(declared(before, 'background-color')).toBe('var(--profile-color)');
    });
  });

  // RG-F4-01: thao tác trên thẻ giữ như cũ.
  describe('card interaction (RG-F4-01)', () => {
    it.each([
      ['connected', true],
      ['disconnected', false],
    ])('does not connect on a single click on a %s card', (_n, isConnected) => {
      renderItem({ isConnected });

      fireEvent.click(section());
      fireEvent.click(screen.getByText('My S3'));

      expect(onConnect).not.toHaveBeenCalled();
    });

    it.each([
      ['connected', true],
      ['disconnected', false],
    ])('connects once on a double click on the status cell of a %s card', (_n, isConnected) => {
      renderItem({ isConnected });

      fireEvent.doubleClick(section());

      expect(onConnect.mock.calls).toEqual([['p1']]);
    });

    it('lets the shared context menu find the profile from the status cell and the name', () => {
      const seen: (string | undefined)[] = [];
      const listener = (e: Event) =>
        seen.push((e.target as HTMLElement).closest<HTMLElement>('[data-profile-key]')?.dataset.profileKey);
      document.addEventListener('contextmenu', listener);
      renderItem();

      fireEvent.contextMenu(section());
      fireEvent.contextMenu(screen.getByText('My S3'));
      document.removeEventListener('contextmenu', listener);

      expect(seen).toEqual(['p1', 'p1']);
    });
  });

  describe('reactivity', () => {
    it('reflects a change of its own profile in the store', () => {
      renderItem();

      act(() =>
        useProfileStore.getState().updateConnectionProfiles('p1', { ...baseProfile, isConnected: true } as never)
      );

      expect(card().querySelector('.lucide-cable')).toBeInTheDocument();
    });

    it('re-renders only when its own profile changes, not when another profile does', () => {
      useProfileStore.setState({
        connectionProfiles: {
          p1: { ...baseProfile, id: 'p1' } as ConnectionProfile,
          p2: { ...baseProfile, id: 'p2', name: 'Other' } as ConnectionProfile,
        },
      });
      renderWithProviders(
        <>
          <ConnectionProfileItem profileKey="p1" connecting={false} onConnect={onConnect} />
          <ConnectionProfileItem profileKey="p2" connecting={false} onConnect={onConnect} />
        </>
      );
      const rendersOf = (id: string) => renders.count.mock.calls.filter(c => c[0] === id).length;
      const before = { p1: rendersOf('p1'), p2: rendersOf('p2') };

      act(() =>
        useProfileStore
          .getState()
          .updateConnectionProfiles('p2', { ...baseProfile, id: 'p2', name: 'Other', isConnected: true } as never)
      );

      expect(rendersOf('p2')).toBeGreaterThan(before.p2);
      expect(rendersOf('p1')).toBe(before.p1);
    });
  });
});
