import { Center, Splitter, Text } from '@mantine/core';
import type { UseSplitterReturnValue } from '@mantine/hooks';
import { ReactFlowProvider } from '@xyflow/react';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ErdCanvas from '@/pages/erd/components/ErdCanvas';
import ErdObjectList from '@/pages/erd/components/ErdObjectList';
import ErdPropertyPanel from '@/pages/erd/components/ErdPropertyPanel';
import ErdToolbar from '@/pages/erd/components/ErdToolbar';
import { FkPickerProvider, useFkPicker } from '@/pages/erd/hooks/useFkPicker';
import { useErdStore } from '@/pages/erd/stores/erdStore';

const OBJECT_PANE = 0;
const PROPERTY_PANE = 2;

/** Nội dung một tab ERD: thanh công cụ, danh sách đối tượng, sơ đồ và thuộc tính. */
function ErdWorkspace({ tabId }: { tabId: string }) {
  const { t } = useTranslation('erd');
  const isNew = useErdStore(s => s.tabs[tabId].status === 'new');
  const canCreateFk = useErdStore(s => {
    const tab = s.tabs[tabId];
    return tab.connected && tab.status === 'ready' && tab.request.provider !== 'sqlite';
  });
  const picker = useFkPicker(tabId, canCreateFk);

  const splitterRef = useRef<UseSplitterReturnValue | null>(null);
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const onCollapseChange = useCallback((pane: number, value: boolean) => {
    setCollapsed(prev => ({ ...prev, [pane]: value }));
  }, []);
  const onToggleObjects = useCallback(() => splitterRef.current?.toggleCollapse(OBJECT_PANE), []);
  const onToggleProperties = useCallback(() => splitterRef.current?.toggleCollapse(PROPERTY_PANE), []);

  return (
    <ReactFlowProvider>
      <FkPickerProvider value={picker}>
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <ErdToolbar
            tabId={tabId}
            canCreateFk={canCreateFk}
            objectsOpen={!collapsed[OBJECT_PANE]}
            propertiesOpen={!collapsed[PROPERTY_PANE]}
            onToggleObjects={onToggleObjects}
            onToggleProperties={onToggleProperties}
          />
          {isNew ? (
            <Center flex={1} p="xl">
              <Text c="var(--ds-muted)" ta="center" maw="30rem">
                {t('erd.picker.hint')}
              </Text>
            </Center>
          ) : (
            <Splitter
              splitterRef={splitterRef}
              onCollapseChange={onCollapseChange}
              lineSize={1}
              withHandle={false}
              handleColor="var(--ds-hairline)"
              style={{ flex: 1, minHeight: 0 }}
            >
              <Splitter.Pane defaultSize="18%" min="12%" collapsible className="ds-panel">
                <ErdObjectList tabId={tabId} />
              </Splitter.Pane>
              <Splitter.Pane defaultSize="60%" min="30%">
                <ErdCanvas tabId={tabId} />
              </Splitter.Pane>
              <Splitter.Pane defaultSize="22%" min="14%" collapsible className="ds-panel">
                <ErdPropertyPanel tabId={tabId} />
              </Splitter.Pane>
            </Splitter>
          )}
        </div>
      </FkPickerProvider>
    </ReactFlowProvider>
  );
}

export default ErdWorkspace;
