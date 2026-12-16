import type { ReactElement, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// RG-F26-01 (mở `/`) và cửa sổ ERD (`/?window=erd`): main.tsx chọn gốc React sau khi dữ liệu khởi động đã sẵn sàng.
const calls = vi.hoisted(() => ({ order: [] as string[], render: undefined as unknown, startupDelay: 0 }));

const AppMock = () => null;
const ErdAppMock = () => null;
const settingLoad = vi.fn(async () => {
  calls.order.push('settingLoad');
});

vi.mock('react-dom/client', () => ({
  createRoot: () => ({
    render: (element: unknown) => {
      calls.order.push('render');
      calls.render = element;
    },
  }),
}));
vi.mock('@/common/stores/settingStore', () => ({ useSettingStore: { getState: () => ({ load: settingLoad }) } }));
vi.mock('@/pages/s3/utils/startup', () => ({
  loadStartupData: vi.fn(async () => {
    await new Promise(resolve => setTimeout(resolve, calls.startupDelay));
    calls.order.push('startup');
  }),
}));
vi.mock('@/components/providers/MotionProvider', () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
// Provider của main.tsx không cần dựng thật: test chỉ kiểm gốc nào được chọn và thứ tự khởi động.
vi.mock('@mantine/core', () => ({ MantineProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@ebay/nice-modal-react', () => ({
  default: { Provider: ({ children }: { children: ReactNode }) => <>{children}</> },
}));
vi.mock('lucide-react', () => ({ LucideProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/common/theme/appTheme', () => ({ appTheme: {} }));
vi.mock('@/common/utils/settingUtils', () => ({
  settingColorSchemeManager: {
    get: () => 'light',
    set: () => {},
    subscribe: () => {},
    unsubscribe: () => {},
    clearValue: () => {},
  },
}));
vi.mock('@/style.css', () => ({}));
vi.mock('@mantine/core/styles.css', () => ({}));

/** Có phần tử với `type` trong cây element không. */
const contains = (node: unknown, type: unknown): boolean => {
  if (!node || typeof node !== 'object') return false;
  const element = node as ReactElement<{ children?: unknown }>;
  if (element.type === type) return true;
  const children = element.props?.children;
  return (Array.isArray(children) ? children : [children]).some(child => contains(child, type));
};

const boot = async (search: string) => {
  window.history.replaceState(null, '', `/${search}`);
  document.body.innerHTML = '<div id="root"></div>';
  vi.resetModules();
  vi.doMock('@/App', () => ({ default: AppMock }));
  vi.doMock('@/pages/erd/ErdApp', () => ({ default: ErdAppMock }));
  await import('@/main');
};

// Mỗi lần `boot` nạp lại module nên cho thời gian rộng khi máy bận.
vi.setConfig({ testTimeout: 30_000 });

describe('main.tsx', () => {
  beforeEach(() => {
    calls.order = [];
    calls.render = undefined;
    calls.startupDelay = 0;
    settingLoad.mockClear();
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('opening / loads the startup data (settings and tabs) first, then renders the App', async () => {
    calls.startupDelay = 20;
    await boot('');

    expect(calls.order).toEqual(['startup', 'render']);
    expect(contains(calls.render, AppMock)).toBe(true);
    expect(contains(calls.render, ErdAppMock)).toBe(false);
    expect(settingLoad).not.toHaveBeenCalled();
  });

  it('opening /?window=erd loads only the settings, then renders the ERD page, never restoring tabs', async () => {
    const { loadStartupData } = await import('@/pages/s3/utils/startup');
    vi.mocked(loadStartupData).mockClear();
    await boot('?window=erd');

    expect(calls.order).toEqual(['settingLoad', 'render']);
    expect(contains(calls.render, ErdAppMock)).toBe(true);
    expect(contains(calls.render, AppMock)).toBe(false);
    expect(vi.mocked((await import('@/pages/s3/utils/startup')).loadStartupData)).not.toHaveBeenCalled();
  });

  it.each(['?window=other', '?window=', '?x=erd'])('treats %s as the main window', async search => {
    await boot(search);

    expect(contains(calls.render, AppMock)).toBe(true);
    expect(settingLoad).not.toHaveBeenCalled();
  });

  it('wraps the page in StrictMode', async () => {
    await boot('');

    expect((calls.render as ReactElement).type).toBe(Symbol.for('react.strict_mode'));
  });
});
