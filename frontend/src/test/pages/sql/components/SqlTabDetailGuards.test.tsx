import { act, screen } from '@testing-library/react';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SqlTabDetail from '@/pages/sql/components/SqlTabDetail';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const bar = vi.hoisted(() => ({ props: {} as Record<string, any> }));

vi.mock('@/pages/sql/components/SqlTabActionBar', () => ({
  default: (props: Record<string, any>) => {
    bar.props = props;
    return <div data-testid="bar" data-options={JSON.stringify(props.profileOptions)} />;
  },
}));
vi.mock('@/pages/sql/components/sqlEditor/SqlEditor', () => ({ default: () => <div /> }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/pages/sql/components/sqlResult/SqlResultPanel', () => ({ default: () => <div /> }));

const tabId = () => useSqlTabStore.getState().activeTab;

describe('SqlTabDetail guards that the disabled buttons normally hide', () => {
  beforeEach(() => {
    useDbProfileStore.getState().reset();
    useSqlTabStore.getState().reset();
  });

  it('Connect without a chosen profile does nothing', async () => {
    renderWithProviders(<SqlTabDetail tabId={tabId()} />);
    await act(async () => bar.props.onClickConnect());
    expect(toast.success).not.toHaveBeenCalled();
    expect(Object.values(useDbProfileStore.getState().dbProfiles).some(p => p?.isConnected)).toBe(false);
  });

  it('Connect on an already connected profile does not toast again', async () => {
    useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local');
    useDbProfileStore.getState().setConnected('mock-pg-local', true);
    renderWithProviders(<SqlTabDetail tabId={tabId()} />);
    await act(async () => bar.props.onClickConnect());
    expect(toast.success).not.toHaveBeenCalled();
  });

  it.each([
    ['is busy', { 'mock-pg-local': true as const }, true],
    ['is not busy', {}, false],
    ['another profile is busy', { other: true as const }, false],
  ])('passes busy to the action bar when the selected profile %s', async (_n, busy, expected) => {
    useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local');
    useDbProfileStore.setState({ busy });
    renderWithProviders(<SqlTabDetail tabId={tabId()} />);
    await screen.findByTestId('bar');
    expect(bar.props.busy).toBe(expected);
  });

  it('passes busy=false without a selected profile', async () => {
    useDbProfileStore.setState({ busy: { 'mock-pg-local': true } });
    renderWithProviders(<SqlTabDetail tabId={tabId()} />);
    await screen.findByTestId('bar');
    expect(bar.props.busy).toBe(false);
  });

  it('lists a missing profile entry with an empty name', async () => {
    useDbProfileStore.setState(state => ({ dbProfiles: { ...state.dbProfiles, broken: undefined } }));
    renderWithProviders(<SqlTabDetail tabId={tabId()} />);
    await screen.findByTestId('bar');
    expect(bar.props.profileOptions).toContainEqual({ name: '', value: 'broken' });
  });
});
