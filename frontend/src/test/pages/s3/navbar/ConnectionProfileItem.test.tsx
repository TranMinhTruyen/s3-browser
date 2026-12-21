import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE_COLOR } from '@/components/modals/modalColors';
import ConnectionProfileItem, { CARD_HEIGHT } from '@/pages/s3/navbar/ConnectionProfileItem';
import { type ConnectionProfile, useProfileStore } from '@/pages/s3/stores/profileStore';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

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

  describe('interaction', () => {
    it('connects with its key on double click', () => {
      renderItem();

      fireEvent.doubleClick(card());

      expect(onConnect).toHaveBeenCalledWith('p1');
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
