import { Menu, useComputedColorScheme } from '@mantine/core';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ExportDbProfile, HasErdRust, OpenErd, OpenErdRust } from '@wails/S3Browser/internal/handlers/dbhandler';
import type { ExportProfileInput } from '@wails/S3Browser/models';
import { FileDown, Network, PlugZap, RefreshCw, SquarePen, Trash, Unplug } from 'lucide-react';
import type { MouseEvent } from 'react';
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useShallow } from 'zustand/react/shallow';
import { useRemeasureOnScale, useUiScale } from '@/common/hooks/useUiScale';
import { callIPC } from '@/common/utils/ipcUtils';
import EmptyState from '@/components/display/EmptyState';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import { showExportProfileModal } from '@/components/modals/lazyModals';
import DbProfileModal from '@/pages/sql/modals/dbProfile/DbProfileModal';
import DbProfileItem, { CARD_HEIGHT } from '@/pages/sql/navbar/DbProfileItem';
import classes from '@/pages/sql/navbar/DbProfiles.module.css';
import DbTreeFilterRow, { DbTreeNoMatchRow } from '@/pages/sql/navbar/DbTreeFilterRow';
import DbTreeRow, { DbTreeStatusRow, NODE_HEIGHT } from '@/pages/sql/navbar/DbTreeRow';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { connectProfile } from '@/pages/sql/utils/connectProfile';
import { isTableDirty } from '@/pages/sql/utils/dirtyTables';
import { flattenTreeCached } from '@/pages/sql/utils/flattenTree';
import { applyTreeFilters, type TreeRow } from '@/pages/sql/utils/treeFilter';

const onExportProfile = (input: ExportProfileInput, signal?: AbortSignal) =>
  callIPC(ExportDbProfile, [input], { signal });

// Tạo khoảng cách phía trên mọi thẻ trừ thẻ đầu tiên để danh sách có khoảng trống 8px bằng nhau ở trên và dưới.
const CARD_GAP = 8;
// Padding dọc bên trong khung cây.
const TREE_PADDING = 8;
// Hoạt ảnh mở/đóng cây: hàng mới so le 25ms mỗi hàng, tối đa 150ms; hàng còn lại trượt cùng lúc.
const ROW_STAGGER_MS = 25;
const ROW_STAGGER_MAX_MS = 150;
// Phải khớp thời lượng `.rowIn` trong DbProfiles.module.css.
const ROW_ANIM_MS = 150;
const ENTER_SETTLE_MS = ROW_STAGGER_MAX_MS + ROW_ANIM_MS;
const NO_DELAYS = new Map<string, number>();

/** Một hàng của danh sách phẳng: thẻ hồ sơ, khoảng đệm, node trong cây hoặc dòng trạng thái. */
type ListRow =
  | { key: string; type: 'card'; profileKey: string }
  | { key: string; type: 'spacer'; profileKey: string; kind: 'tree-start' | 'tree-end' }
  | (TreeRow & { key: string; profileKey: string })
  | { key: string; type: 'status'; profileKey: string; status: 'loading' | 'error' | 'empty' };

type DbTreeSnapshot = ReturnType<typeof useDbTreeStore.getState>;

const toListRow = (profileKey: string, row: TreeRow): ListRow => {
  const key = row.type === 'node' ? row.flat.node.value : `${row.type.toLowerCase()}:${row.group}`;
  return { ...row, key, profileKey };
};

/** Danh sách phẳng: thẻ của mọi hồ sơ, kèm cây (đã lọc) của các hồ sơ đang mở Accordion. */
function buildRows(
  keys: string[],
  { opened, trees, expanded }: Pick<DbTreeSnapshot, 'opened' | 'trees' | 'expanded'>,
  filters: DbTreeSnapshot['filters']
): ListRow[] {
  return keys.flatMap((key): ListRow[] => {
    const card: ListRow = { key, type: 'card', profileKey: key };
    const tree = opened[key] ? trees[key] : undefined;
    if (!tree) return [card];
    const treeStart: ListRow = { key: `tree-start:${key}`, type: 'spacer', profileKey: key, kind: 'tree-start' };
    const treeEnd: ListRow = { key: `tree-end:${key}`, type: 'spacer', profileKey: key, kind: 'tree-end' };
    if (tree.status !== 'ready' || tree.nodes.length === 0) {
      const status = tree.status === 'ready' ? 'empty' : tree.status;
      return [card, treeStart, { key: `status:${key}`, type: 'status', profileKey: key, status }, treeEnd];
    }
    const nodes = applyTreeFilters(flattenTreeCached(tree.nodes, expanded), filters);
    return [card, treeStart, ...nodes.map(row => toListRow(key, row)), treeEnd];
  });
}

/** Chiều cao hàng tính bằng px ở cỡ giao diện trung bình (gồm khoảng đệm của thẻ hoặc cây). */
const getRowHeight = (row: ListRow, index: number) =>
  row.type === 'card' ? CARD_HEIGHT + (index > 0 ? CARD_GAP : 0) : row.type === 'spacer' ? TREE_PADDING : NODE_HEIGHT;

/**
 * Danh sách hồ sơ cơ sở dữ liệu được virtualize, dùng chung menu click phải (cùng cách hoạt động với danh sách S3).
 * Thẻ và cây đối tượng của các hồ sơ đang mở nằm trong cùng một danh sách phẳng nên các hàng cây cũng được virtualize.
 */
function DbProfiles() {
  const { t } = useTranslation('sqlNavbar');
  const [menuKey, setMenuKey] = useState<string | null>(null);
  // Menu mở trên node database (PostgreSQL) thì chỉ có mục mở/đóng database.
  const [menuDb, setMenuDb] = useState<string | null>(null);
  // Schema được click phải; menu khi đó chỉ có mục View ERD.
  const [menuSchema, setMenuSchema] = useState<{ database: string; schema: string } | null>(null);
  const [hasErdRust, setHasErdRust] = useState(false);
  const scheme = useComputedColorScheme('light');
  const scrollRef = useRef<HTMLDivElement>(null);

  const keys = useDbProfileStore(useShallow(s => Object.keys(s.dbProfiles)));
  // Chỉ cần cờ kết nối của hồ sơ sở hữu menu dùng chung (undefined = không có menu / đã xóa).
  const menuConnected = useDbProfileStore(s => (menuKey ? s.dbProfiles[menuKey]?.isConnected : undefined));
  const menuBusy = useDbProfileStore(s => !!(menuKey && s.busy[menuKey]));
  const menuProvider = useDbProfileStore(s => (menuKey ? s.dbProfiles[menuKey]?.provider : undefined));
  const getDbProfileById = useDbProfileStore(s => s.getDbProfileById);
  const removeDbProfile = useDbProfileStore(s => s.removeDbProfile);
  const disconnectDbProfile = useDbProfileStore(s => s.disconnectDbProfile);
  const clearProfile = useSqlTabStore(s => s.clearProfile);
  const closeProfileTables = useSqlTabStore(s => s.closeProfileTables);
  const openTreeProfile = useDbTreeStore(s => s.openProfile);
  const toggleTreeProfile = useDbTreeStore(s => s.toggleProfile);
  const toggleTreeNode = useDbTreeStore(s => s.toggleNode);
  const selectTreeNode = useDbTreeStore(s => s.selectNode);
  const refreshTreeProfile = useDbTreeStore(s => s.refreshProfile);
  const dropTreeProfile = useDbTreeStore(s => s.dropProfile);
  const openTreeDatabase = useDbTreeStore(s => s.openDatabase);
  const closeTreeDatabase = useDbTreeStore(s => s.closeDatabase);
  const menuDbStatus = useDbTreeStore(s =>
    menuKey && menuDb !== null ? (s.trees[menuKey]?.dbs[menuDb]?.status ?? 'closed') : null
  );
  const openedTrees = useDbTreeStore(s => s.opened);
  const trees = useDbTreeStore(s => s.trees);
  const expanded = useDbTreeStore(s => s.expanded);
  const selectedNode = useDbTreeStore(s => s.selected);
  const openTableTab = useSqlTabStore(s => s.openTableTab);
  // Hồ sơ của tab đang chọn: cây của hồ sơ tự mở nếu đang đóng.
  const activeTab = useSqlTabStore(s => s.activeTab);
  const activeProfileId = useSqlTabStore(s => s.tabList[activeTab]?.profileId ?? null);
  const activeConnected = useDbProfileStore(s => !!(activeProfileId && s.dbProfiles[activeProfileId]?.isConnected));

  // Ngắt kết nối hoặc xóa sẽ đóng các tab bảng của hồ sơ: hỏi xác nhận trước nếu còn thay đổi hàng chưa lưu.
  const confirmDiscardEdits = useCallback(async (key: string, name: string) => {
    const { tabList } = useSqlTabStore.getState();
    const dirty = Object.entries(tabList).some(([id, tab]) => tab.profileId === key && tab.table && isTableDirty(id));
    return !dirty || (await ConfirmModal.show({ type: 'warning', confirmCode: 'C000013', params: { name } }));
  }, []);

  const onClickDisconnect = useCallback(
    async (key: string) => {
      const profile = getDbProfileById(key);
      if (!profile?.isConnected || useDbProfileStore.getState().busy[key]) return;
      if (!(await confirmDiscardEdits(key, profile.name))) return;
      if (!(await disconnectDbProfile(key))) return;
      dropTreeProfile(key);
      closeProfileTables(key);
      toast.success(t('toast.disconnected', { name: profile.name }));
    },
    [getDbProfileById, confirmDiscardEdits, disconnectDbProfile, dropTreeProfile, closeProfileTables, t]
  );

  const onClickEditProfile = useCallback(
    (key: string) => {
      const profile = getDbProfileById(key);
      if (profile && !useDbProfileStore.getState().busy[key]) void DbProfileModal.show({ profile });
    },
    [getDbProfileById]
  );

  const onClickDeleteProfile = useCallback(
    async (key: string) => {
      const profile = getDbProfileById(key);
      if (!profile || useDbProfileStore.getState().busy[key]) return;

      if (profile.isConnected) {
        const confirmDisconnect = await ConfirmModal.show({ type: 'warning', confirmCode: 'C000003' });
        if (!confirmDisconnect) return;
      }

      const confirmDelete = await ConfirmModal.show({ type: 'warning', confirmCode: 'C000002', danger: true });
      if (!confirmDelete) return;
      if (!(await confirmDiscardEdits(key, profile.name))) return;

      if (!(await removeDbProfile(key))) return;
      dropTreeProfile(key);
      closeProfileTables(key);
      clearProfile(key);
      toast.success(t('toast.deleted', { name: profile.name }));
    },
    [getDbProfileById, confirmDiscardEdits, removeDbProfile, dropTreeProfile, closeProfileTables, clearProfile, t]
  );

  // Dùng một menu ngữ cảnh chung cho mọi hàng (mỗi hàng tạo một Menu sẽ tốn tài nguyên khi có hàng trăm hồ sơ).
  // Click phải xác định hàng từ DOM; Mantine đặt menu tại vị trí con trỏ.
  const onContextMenuRows = useCallback((e: MouseEvent<HTMLElement>) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('[data-profile-key]');
    if (row?.dataset.profileKey) {
      setMenuKey(row.dataset.profileKey);
      setMenuDb(row.dataset.database ?? null);
      const { schema, schemaDatabase = '' } = row.dataset;
      setMenuSchema(schema === undefined ? null : { database: schemaDatabase, schema });
    } else e.preventDefault();
  }, []);

  const onChangeMenu = useCallback((opened: boolean) => {
    if (!opened) {
      setMenuKey(null);
      setMenuDb(null);
      setMenuSchema(null);
    }
  }, []);

  // Đóng database: hỏi xác nhận nếu tab bảng của database còn thay đổi chưa commit, rồi đóng ở backend và đóng các tab bảng.
  const onClickCloseDatabase = useCallback(
    async (key: string, database: string) => {
      const { tabList } = useSqlTabStore.getState();
      const dirty = Object.entries(tabList).some(
        ([id, tab]) => tab.profileId === key && tab.database === database && tab.table && isTableDirty(id)
      );
      if (dirty && !(await ConfirmModal.show({ type: 'warning', confirmCode: 'C000015', params: { database } })))
        return;
      if (!(await closeTreeDatabase(key, database))) return;
      closeProfileTables(key, database);
    },
    [closeTreeDatabase, closeProfileTables]
  );

  const onClickMenuOpenDatabase = useCallback(
    () => menuKey && menuDb !== null && openTreeDatabase(menuKey, menuDb),
    [menuKey, menuDb, openTreeDatabase]
  );
  const onClickMenuCloseDatabase = useCallback(
    () => menuKey && menuDb !== null && onClickCloseDatabase(menuKey, menuDb),
    [menuKey, menuDb, onClickCloseDatabase]
  );
  // MySQL/MariaDB không có tầng schema: database đã mở chính là schema.
  const isFlatSql = menuProvider === 'mysql' || menuProvider === 'mariadb';
  const menuErd = useMemo(() => {
    if (menuSchema) return menuSchema;
    return isFlatSql && menuDb !== null && menuDbStatus === 'ready' ? { database: menuDb, schema: menuDb } : null;
  }, [menuSchema, isFlatSql, menuDb, menuDbStatus]);
  // Tham số chung của hai mục View ERD; null khi hồ sơ đã mất.
  const getErdInput = useCallback(() => {
    const profile = menuKey ? getDbProfileById(menuKey) : undefined;
    if (!profile || !menuErd) return null;
    const { id: profileId, name: profileName, provider } = profile;
    return { request: { profileId, profileName, provider, ...menuErd }, dark: scheme === 'dark' };
  }, [menuKey, menuErd, getDbProfileById, scheme]);
  const onClickMenuViewErd = useCallback(async () => {
    const input = getErdInput();
    if (input) await callIPC(OpenErd, [input]);
  }, [getErdInput]);
  const onClickMenuViewErdRust = useCallback(async () => {
    const input = getErdInput();
    if (input) await callIPC(OpenErdRust, [input]);
  }, [getErdInput]);

  // Exe của ERD Rust được hỏi lại mỗi lần mở menu có View ERD; câu trả lời của menu đã đóng bị bỏ.
  const hasMenuErd = menuErd !== null;
  useEffect(() => {
    if (!hasMenuErd) return;
    let stale = false;
    void callIPC(HasErdRust, []).then(found => {
      if (!stale) setHasErdRust(found === true);
    });
    return () => {
      stale = true;
      setHasErdRust(false);
    };
  }, [hasMenuErd]);

  const onClickMenuConnect = useCallback(() => menuKey && connectProfile(menuKey), [menuKey]);
  const onClickMenuDisconnect = useCallback(() => menuKey && onClickDisconnect(menuKey), [menuKey, onClickDisconnect]);
  const onClickMenuRefresh = useCallback(() => menuKey && refreshTreeProfile(menuKey), [menuKey, refreshTreeProfile]);
  const onClickMenuEdit = useCallback(() => menuKey && onClickEditProfile(menuKey), [menuKey, onClickEditProfile]);
  const onClickMenuExport = useCallback(() => {
    const profile = getDbProfileById(menuKey);
    if (profile) {
      void showExportProfileModal({
        profile: { id: profile.id, name: profile.name },
        hasSecret: profile.hasSecret,
        onExport: onExportProfile,
      });
    }
  }, [menuKey, getDbProfileById]);
  const onClickMenuDelete = useCallback(
    () => menuKey && onClickDeleteProfile(menuKey),
    [menuKey, onClickDeleteProfile]
  );

  // Chọn tab của hồ sơ đã kết nối sẽ mở cây nếu cây đang đóng; cây được mở hoặc đóng thủ công sẽ giữ trạng thái đó.
  // activeTab: chọn tab khác của cùng hồ sơ phải mở lại cây nếu người dùng đã đóng.
  useEffect(() => {
    if (activeProfileId && activeConnected) void openTreeProfile(activeProfileId);
  }, [activeTab, activeProfileId, activeConnected, openTreeProfile]);

  // Ô nhập đọc store ngay; danh sách lọc theo giá trị hoãn để gõ không bị chặn.
  const filters = useDeferredValue(useDbTreeStore(s => s.filters));
  const rows = useMemo(
    () => buildRows(keys, { opened: openedTrees, trees, expanded }, filters),
    [keys, openedTrees, trees, expanded, filters]
  );

  const scale = useUiScale();

  // React Compiler đang tắt nên quy tắc lint chỉ dành cho compiler này không áp dụng.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    // Chiều cao hàng cố định: virtualizer không cần đo nên kích thước cuộn ổn định trong khi cuộn.
    // Làm tròn: ở cỡ nhỏ/lớn, scale tạo px lẻ khiến icon mờ và translateY lệch nửa pixel.
    estimateSize: idx => Math.round(getRowHeight(rows[idx], idx) * scale),
    getItemKey: idx => rows[idx].key,
    overscan: 10,
  });

  useRemeasureOnScale(virtualizer, scale);

  // Hàng mới (do mở cây/nút) kèm độ trễ so le; lần render đầu, lúc chưa có hàng và hàng mount do cuộn không nằm trong map.
  // Map chỉ có hiệu lực tới khi hoạt ảnh xong (settledRows === rows), để hàng mount lại sau đó không animate lại.
  // Chỉ đọc ref prevKeys (cập nhật ở effect bên dưới) nên kết quả ổn định kể cả khi render lại.
  const prevKeys = useRef<Set<string> | null>(null);
  // Hàng đổi do gõ ô lọc thì không animate.
  const prevFilters = useRef(filters);
  const listRef = useRef<HTMLDivElement>(null);
  const [settledRows, setSettledRows] = useState<ListRow[] | null>(null);
  const enterDelays = useMemo(() => {
    const delays = new Map<string, number>();
    const prev = prevKeys.current;
    if (!prev || prev.size === 0 || prevFilters.current !== filters) return delays;
    let i = 0;
    for (const row of rows)
      if (!prev.has(row.key)) delays.set(row.key, Math.min(i++ * ROW_STAGGER_MS, ROW_STAGGER_MAX_MS));
    return delays;
  }, [rows, filters]);
  const activeDelays = settledRows === rows ? NO_DELAYS : enterDelays;

  // Danh sách đổi: chỉ khi MỞ (có hàng mới, không có hàng bị bỏ) mới bật trượt mượt cho các hàng còn lại (gỡ thuộc tính,
  // không render lại). Hết ENTER_SETTLE_MS thì gỡ trượt và tắt hoạt ảnh vào của các hàng mới.
  useLayoutEffect(() => {
    const prev = prevKeys.current;
    const next = new Set(rows.map(r => r.key));
    prevKeys.current = next;
    prevFilters.current = filters;
    const list = listRef.current;
    const hasNew = enterDelays.size > 0;
    if (!hasNew || !prev || !list) return;
    const removed = [...prev].some(key => !next.has(key));
    if (!removed) list.setAttribute('data-slide', '');
    const timer = setTimeout(() => {
      list.removeAttribute('data-slide');
      setSettledRows(rows);
    }, ENTER_SETTLE_MS);
    return () => {
      clearTimeout(timer);
      list.removeAttribute('data-slide');
    };
  }, [rows, enterDelays, filters]);

  const virtualItems = virtualizer.getVirtualItems();
  const menuOpened = menuKey !== null && menuConnected !== undefined;

  // Menu neo tại vị trí con trỏ nên đóng menu khi danh sách cuộn (chỉ đăng ký listener khi đang mở).
  useEffect(() => {
    const el = scrollRef.current;
    if (!menuOpened || !el) return;
    const onScroll = () => {
      setMenuKey(null);
      setMenuDb(null);
      setMenuSchema(null);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [menuOpened]);

  return (
    <div ref={scrollRef} style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0.5rem' }}>
      {keys.length === 0 ? <EmptyState text={t('profile.empty')} /> : null}
      <Menu width="12.5rem" opened={menuOpened} onChange={onChangeMenu}>
        <Menu.ContextMenu>
          <div
            ref={listRef}
            className={classes.list}
            style={{ position: 'relative', height: virtualizer.getTotalSize() }}
            onContextMenu={onContextMenuRows}
          >
            {virtualItems.map(item => {
              const row = rows[item.index];
              // Một nhóm gồm thẻ và các hàng cây bên dưới; hàng trước thẻ tiếp theo (hoặc cuối danh sách) sẽ đóng nhóm.
              const hasTreeBelow = rows[item.index + 1] ? rows[item.index + 1].type !== 'card' : false;
              const enterDelay = activeDelays.get(row.key);
              const treeClassName = [
                classes.inGroup,
                row.type === 'spacer' && row.kind === 'tree-end' ? classes.groupEnd : '',
              ]
                .filter(Boolean)
                .join(' ');
              const groupClassName =
                row.type === 'card' ? (hasTreeBelow ? classes.cardOpen : undefined) : treeClassName;
              const className = [classes.item, groupClassName, enterDelay === undefined ? '' : classes.rowIn]
                .filter(Boolean)
                .join(' ');
              return (
                <div
                  key={item.key}
                  className={className}
                  data-profile-key={row.type === 'spacer' ? row.profileKey : undefined}
                  style={{
                    position: 'absolute',
                    width: '100%',
                    height: item.size,
                    boxSizing: 'border-box',
                    // Khoảng cách trên thẻ dùng rem nên thay đổi theo cỡ giao diện như chính thẻ.
                    paddingTop: row.type === 'card' && item.index > 0 ? `${CARD_GAP / 16}rem` : undefined,
                    transform: `translateY(${item.start}px)`,
                    animationDelay: enterDelay ? `${enterDelay}ms` : undefined,
                  }}
                >
                  {row.type === 'card' ? (
                    <DbProfileItem
                      profileKey={row.profileKey}
                      onConnect={connectProfile}
                      onToggleTree={toggleTreeProfile}
                    />
                  ) : row.type === 'node' ? (
                    <DbTreeRow
                      profileKey={row.profileKey}
                      flat={row.flat}
                      selected={row.flat.node.value === selectedNode}
                      onToggle={toggleTreeNode}
                      onSelect={selectTreeNode}
                      onOpenTable={openTableTab}
                      onOpenDatabase={openTreeDatabase}
                    />
                  ) : row.type === 'filter' ? (
                    <DbTreeFilterRow group={row.group} level={row.level} />
                  ) : row.type === 'noMatch' ? (
                    <DbTreeNoMatchRow level={row.level} />
                  ) : row.type === 'status' ? (
                    <DbTreeStatusRow status={row.status} />
                  ) : null}
                </div>
              );
            })}
          </div>
        </Menu.ContextMenu>

        <Menu.Dropdown>
          {menuErd && (
            <Menu.Item leftSection={<Network size="1rem" />} onClick={onClickMenuViewErd}>
              {t('contextMenu.viewErd')}
            </Menu.Item>
          )}
          {menuErd && hasErdRust && (
            <Menu.Item leftSection={<Network size="1rem" />} onClick={onClickMenuViewErdRust}>
              {t('contextMenu.viewErdRust')}
            </Menu.Item>
          )}
          {menuDbStatus !== null && menuDbStatus !== 'ready' && (
            <Menu.Item
              leftSection={<PlugZap size="1rem" />}
              disabled={menuDbStatus === 'loading'}
              onClick={onClickMenuOpenDatabase}
            >
              {t('contextMenu.openDatabase')}
            </Menu.Item>
          )}
          {menuDbStatus === 'ready' && (
            <Menu.Item leftSection={<Unplug size="1rem" />} color="red" onClick={onClickMenuCloseDatabase}>
              {t('contextMenu.closeDatabase')}
            </Menu.Item>
          )}
          {menuDbStatus === null && !menuSchema && (
            <>
              {!menuConnected && (
                <Menu.Item leftSection={<PlugZap size="1rem" />} disabled={menuBusy} onClick={onClickMenuConnect}>
                  {t('contextMenu.connect')}
                </Menu.Item>
              )}
              {menuConnected && (
                <Menu.Item
                  leftSection={<Unplug size="1rem" />}
                  color="red"
                  disabled={menuBusy}
                  onClick={onClickMenuDisconnect}
                >
                  {t('contextMenu.disconnect')}
                </Menu.Item>
              )}
              {menuConnected && (
                <Menu.Item leftSection={<RefreshCw size="1rem" />} disabled={menuBusy} onClick={onClickMenuRefresh}>
                  {t('contextMenu.refresh')}
                </Menu.Item>
              )}
              {!menuConnected && (
                <Menu.Item leftSection={<SquarePen size="1rem" />} disabled={menuBusy} onClick={onClickMenuEdit}>
                  {t('contextMenu.edit')}
                </Menu.Item>
              )}
              <Menu.Item leftSection={<FileDown size="1rem" />} onClick={onClickMenuExport}>
                {t('contextMenu.export')}
              </Menu.Item>
              <Menu.Divider />
              <Menu.Item
                leftSection={<Trash size="1rem" />}
                color="red"
                disabled={menuBusy}
                onClick={onClickMenuDelete}
              >
                {t('contextMenu.delete')}
              </Menu.Item>
            </>
          )}
        </Menu.Dropdown>
      </Menu>
    </div>
  );
}

export default DbProfiles;
