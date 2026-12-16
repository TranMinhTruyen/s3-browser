import type { ErdRequest } from '@wails/S3Browser/models';
import { type ErdTab, useErdStore } from '@/pages/erd/stores/erdStore';
import type { ErdFk, ErdTable } from '@/pages/erd/utils/erdGraph';

export const erdRequest = (extra: Partial<ErdRequest> = {}): ErdRequest =>
  ({
    profileId: 'p1',
    profileName: 'Local PG',
    provider: 'postgres',
    database: 'app',
    schema: 'public',
    ...extra,
  }) as ErdRequest;

export const erdTabId = (r: ErdRequest = erdRequest()) => JSON.stringify([r.profileId, r.database, r.schema]);

export const erdColumn = (name: string, extra: Partial<ErdTable['columns'][number]> = {}) => ({
  name,
  type: 'int',
  notNull: false,
  pk: false,
  fk: false,
  ...extra,
});

export const USERS: ErdTable = {
  id: 'public/users',
  schema: 'public',
  table: 'users',
  ghost: false,
  columns: [erdColumn('id', { pk: true, notNull: true }), erdColumn('name', { type: 'text' })],
};
export const ORDERS: ErdTable = {
  id: 'public/orders',
  schema: 'public',
  table: 'orders',
  ghost: false,
  columns: [erdColumn('id', { pk: true, notNull: true }), erdColumn('user_id', { fk: true })],
};
export const GHOST: ErdTable = {
  id: 'audit/log',
  schema: 'audit',
  table: 'log',
  ghost: true,
  columns: [erdColumn('id', { type: '' })],
};
export const FK_USER: ErdFk = {
  id: 'public/orders#0',
  name: 'fk_orders_user',
  sourceId: 'public/orders',
  columns: ['user_id'],
  targetId: 'public/users',
  refSchema: 'public',
  refTable: 'users',
  refColumns: ['id'],
};

/** Đặt một tab ERD vào store (không qua IPC) và chọn nó làm tab đang mở. Trả id tab. */
export function seedErdTab(extra: Partial<ErdTab> = {}, request: ErdRequest = erdRequest()): string {
  const id = erdTabId(request);
  const tab: ErdTab = {
    request,
    pick: null,
    schemas: null,
    status: 'ready',
    connected: true,
    tables: [USERS, ORDERS],
    fks: [FK_USER],
    positions: { [USERS.id]: { x: 10, y: 20 }, [ORDERS.id]: { x: 300, y: 40 } },
    rootPx: 16,
    viewport: null,
    selected: null,
    ...extra,
  };
  useErdStore.setState({ tabs: { [id]: tab }, order: [id], activeTab: id });
  return id;
}
