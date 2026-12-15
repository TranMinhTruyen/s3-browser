import { Group, Tooltip } from '@mantine/core';
import { PanelLeft, PanelRight, RefreshCw, Spline } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import ActionIcon from '@/components/buttons/ActionIcon';
import Button from '@/components/buttons/Button';
import ErdPickers from '@/pages/erd/components/ErdPickers';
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
    <Group className="ds-bar" gap="0.75rem" wrap="nowrap" justify="space-between">
      <ErdPickers tabId={tabId} />

      {!isNew && (
        <Group gap="0.25rem" wrap="nowrap" style={{ flexShrink: 0 }}>
          <ActionIcon className="ds-quiet" tooltip={t('erd.refresh')} disabled={!canRefresh} onClick={onClickRefresh}>
            <RefreshCw size="1.125rem" />
          </ActionIcon>
          <ActionIcon
            className="ds-quiet"
            tooltip={t('erd.toggleObjects')}
            aria-pressed={objectsOpen}
            onClick={onToggleObjects}
          >
            <PanelLeft size="1.125rem" />
          </ActionIcon>
          <ActionIcon
            className="ds-quiet"
            tooltip={t('erd.toggleProperties')}
            aria-pressed={propertiesOpen}
            onClick={onToggleProperties}
          >
            <PanelRight size="1.125rem" />
          </ActionIcon>
          <Tooltip label={t('erd.fk.sqliteUnsupported')} disabled={provider !== 'sqlite'}>
            {/* span: trình duyệt không gửi sự kiện rê chuột tới nút bị tắt nên tooltip cần phần tử bọc. */}
            <span style={{ display: 'inline-flex', marginLeft: '0.5rem' }}>
              <Button
                className="ds-pill"
                variant={active ? 'outline' : 'filled'}
                leftSection={<Spline size="1rem" />}
                aria-pressed={active}
                disabled={!canCreateFk}
                onClick={onToggle}
              >
                {t('erd.fk.new')}
              </Button>
            </span>
          </Tooltip>
        </Group>
      )}
    </Group>
  );
}

export default ErdToolbar;
