import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CloseDbTab } from '@wails/S3Browser/internal/handlers/dbhandler';
import { memo, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import SqlFileChoiceModal from '@/pages/sql/modals/fileChoice/SqlFileChoiceModal';
import SqlTabPage from '@/pages/sql/SqlTabPage';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({ CloseDbTab: vi.fn() }));
vi.mock('@/pages/sql/modals/fileChoice/SqlFileChoiceModal', () => ({ default: { show: vi.fn() } }));

const detail = vi.hoisted(() => ({ created: 0 }));
const dnd = vi.hoisted(() => ({
  props: {} as Record<string, any>,
  overlayProps: {} as Record<string, any>,
  sortableProps: {} as Record<string, any>,
  sensors: [] as any[],
}));

vi.mock('@/pages/sql/components/SqlTabDetail', () => ({
  default: memo(({ tabId }: { tabId: string }) => {
    const [instance] = useState(() => detail.created++);
    return <div data-testid={`detail-${tabId}`} data-instance={instance} />;
  }),
}));
vi.mock('@/pages/sql/components/tableStructure/TableStructureDetail', () => ({
  default: ({ tabId }: { tabId: string }) => <div data-testid={`table-${tabId}`} />,
}));
vi.mock('@/components/tabs/TabDragPreview', () => ({
  default: ({ label, closable }: any) => (
    <div data-testid="preview">
      {label}
      {`:${closable}`}
    </div>
  ),
}));
vi.mock('@/pages/sql/components/SqlTabLabel', () => ({
  default: ({ tabId }: { tabId: string }) => <span>{`label-${tabId}`}</span>,
}));
vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);
vi.mock('@dnd-kit/core', () => {
  class PointerSensor {}
  return {
    PointerSensor,
    useSensor: (sensor: unknown, options: unknown) => ({ sensor, options }),
    useSensors: (...sensors: unknown[]) => {
      dnd.sensors = sensors;
      return sensors;
    },
    DndContext: ({ children, ...props }: any) => {
      dnd.props = props;
      return <>{children}</>;
    },
    DragOverlay: ({ children, ...props }: any) => {
      dnd.overlayProps = props;
      return <div data-testid="overlay">{children}</div>;
    },
  };
});
vi.mock('@dnd-kit/sortable', () => ({
  horizontalListSortingStrategy: 'horizontal',
  SortableContext: ({ children, ...props }: any) => {
    dnd.sortableProps = props;
    return <>{children}</>;
  },
  useSortable: () => ({
    attributes: { role: 'button', tabIndex: 0, 'aria-describedby': 'x' },
    listeners: {},
    setNodeRef: () => {},
    transform: null,
    transition: undefined,
    isDragging: false,
  }),
}));
vi.mock('@dnd-kit/modifiers', () => ({ restrictToHorizontalAxis: 'h', restrictToFirstScrollableAncestor: 's' }));
vi.mock('@dnd-kit/utilities', () => ({ CSS: { Translate: { toString: () => '' } } }));

const tabIds = () => Object.keys(useSqlTabStore.getState().tabList);
const choiceMock = vi.mocked(SqlFileChoiceModal.show);
const closeButtons = () => screen.getAllByRole('button', { name: 'Close tab' });

/** Hai tab: tab đầu có truy vấn đang chạy (giả lập bằng câu SQL dài), tab sau là tab nháp rỗng. */
function setupRunningTab() {
  const [running] = tabIds();
  useSqlTabStore.getState().setQuery(running, 'SELECT pg_sleep(10)');
  useSqlTabStore.getState().addTab();
  return running;
}

describe('SqlTabPage closing a tab with unsaved SQL', () => {
  beforeEach(() => {
    useSqlTabStore.getState().reset();
    detail.created = 0;
    vi.mocked(callIPC).mockImplementation((async (fn: (...a: unknown[]) => unknown, args: unknown[]) =>
      fn(...args)) as never);
  });

  it('Do not save: removes the tab and its detail and tells the backend once (the running query is cancelled there)', async () => {
    choiceMock.mockResolvedValue('secondary' as never);
    renderWithProviders(<SqlTabPage />);
    const running = setupRunningTab();
    await waitFor(() => expect(closeButtons()).toHaveLength(2));
    await userEvent.click(screen.getAllByRole('tab', { name: /label-/ })[0]);
    expect(screen.getByTestId(`detail-${running}`)).toBeInTheDocument();

    await userEvent.click(closeButtons()[0]);

    await waitFor(() => expect(tabIds()).not.toContain(running));
    expect(screen.queryByTestId(`detail-${running}`)).not.toBeInTheDocument();
    expect(CloseDbTab).toHaveBeenCalledTimes(1);
    expect(CloseDbTab).toHaveBeenCalledWith({ tabId: running });
  });

  it('Cancel: keeps the tab, its detail and the running query, and does not tell the backend', async () => {
    choiceMock.mockResolvedValue('cancel' as never);
    renderWithProviders(<SqlTabPage />);
    const running = setupRunningTab();
    await waitFor(() => expect(closeButtons()).toHaveLength(2));
    await userEvent.click(screen.getAllByRole('tab', { name: /label-/ })[0]);

    await userEvent.click(closeButtons()[0]);

    await waitFor(() => expect(choiceMock).toHaveBeenCalledTimes(1));
    expect(tabIds()).toContain(running);
    expect(useSqlTabStore.getState().queryByTab[running]).toBe('SELECT pg_sleep(10)');
    expect(screen.getByTestId(`detail-${running}`)).toBeInTheDocument();
    expect(CloseDbTab).not.toHaveBeenCalled();
  });

  it('an empty tab closes at once without asking', async () => {
    renderWithProviders(<SqlTabPage />);
    useSqlTabStore.getState().addTab();
    await waitFor(() => expect(closeButtons()).toHaveLength(2));

    await userEvent.click(closeButtons()[1]);

    expect(choiceMock).not.toHaveBeenCalled();
    expect(tabIds()).toHaveLength(1);
  });
});
