import { Group } from '@mantine/core';
import { PanelLeft, PanelRight, RefreshCw, Spline } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import ActionIcon from '@/components/buttons/ActionIcon';
import ErdPickers from '@/pages/erd/components/ErdPickers';
import classes from '@/pages/erd/ErdApp.module.css';
import { useFkPickerContext } from '@/pages/erd/hooks/useFkPicker';
import { useErdStore } from '@/pages/erd/stores/erdStore';

type ErdToolbarProps = {
  tabId: string;
  canCreateFk: boolean;
  objectsOpen: boolean;
  propertiesOpen: boolean;
  onToggleObjects: () => void;
  onToggleProperties: () => void;
};

/** Thanh công cụ: ô chọn hồ sơ, database, schema bên trái; làm mới, ẩn/hiện panel và New Foreign Key bên phải (ẩn ở tab trống). Nút zoom nằm trên sơ đồ. */
function ErdToolbar(props: ErdToolbarProps) {
  const { tabId, canCreateFk, objectsOpen, propertiesOpen, onToggleObjects, onToggleProperties } = props;
  const { t } = useTranslation('erd');
  const provider = useErdStore(s => s.tabs[tabId].request.provider);
  const isNew = useErdStore(s => s.tabs[tabId].status === 'new');
  const canRefresh = useErdStore(s => s.tabs[tabId].connected && s.tabs[tabId].status !== 'loading');
  const load = useErdStore(s => s.load);
  const loadSchemaNames = useErdStore(s => s.loadSchemaNames);
  const { active, onToggle } = useFkPickerContext();

  const onClickRefresh = useCallback(() => {
    void load(tabId, { keepPositions: true });
    void loadSchemaNames(tabId);
  }, [load, loadSchemaNames, tabId]);

  return (
    <Group className={`ds-bar ${classes.toolbar}`} gap="0.75rem" wrap="nowrap" justify="space-between">
      <ErdPickers tabId={tabId} />

      {!isNew && (
        <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
          <ActionIcon color="blue" tooltip={t('erd.refresh')} disabled={!canRefresh} onClick={onClickRefresh}>
            <RefreshCw />
          </ActionIcon>
          <ActionIcon
            color={objectsOpen ? 'blue' : 'gray'}
            tooltip={t('erd.toggleObjects')}
            aria-pressed={objectsOpen}
            onClick={onToggleObjects}
          >
            <PanelLeft />
          </ActionIcon>
          <ActionIcon
            color={propertiesOpen ? 'blue' : 'gray'}
            tooltip={t('erd.toggleProperties')}
            aria-pressed={propertiesOpen}
            onClick={onToggleProperties}
          >
            <PanelRight />
          </ActionIcon>
          {/* Xanh dương khi đang ở chế độ chọn cột; SQLite thì tooltip giải thích vì sao nút tắt. */}
          <ActionIcon
            color={active ? 'blue' : 'gray'}
            tooltip={t(provider === 'sqlite' ? 'erd.fk.sqliteUnsupported' : 'erd.fk.new')}
            aria-label={t('erd.fk.new')}
            aria-pressed={active}
            disabled={!canCreateFk}
            onClick={onToggle}
          >
            <Spline />
          </ActionIcon>
        </Group>
      )}
    </Group>
  );
}

export default ErdToolbar;
