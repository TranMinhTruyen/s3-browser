import { CloseButton, Group } from '@mantine/core';
import { memo, type ReactNode } from 'react';
import chrome from './chromeTab.module.css';
import classes from './SortableTab.module.css';
import { STRIP_STYLE, TAB_HEIGHT, TAB_WIDTH } from './tabConst';

type TabDragPreviewProps = {
  label: ReactNode;
  closable: boolean;
};

/** Bản sao chỉ để hiển thị của tab trong DragOverlay (không phải Tabs.Tab nên không tạo role="tab" trùng lặp). */
function TabDragPreview({ label, closable }: TabDragPreviewProps) {
  return (
    <Group
      className={`${chrome.tab} ${chrome.picture}`}
      data-active
      gap="xs"
      wrap="nowrap"
      justify="space-between"
      p="0.5rem"
      h={TAB_HEIGHT}
      w={TAB_WIDTH}
      style={{ ...STRIP_STYLE, cursor: 'grabbing' }}
    >
      {/* Nhãn không nhận chuột để tooltip của nó không mở trên ảnh kéo. */}
      <div style={{ minWidth: 0, flex: 1, pointerEvents: 'none' }}>{label}</div>
      {closable && (
        <CloseButton
          component="span"
          className={`${chrome.close} ${classes.close}`}
          style={{ flexShrink: 0, pointerEvents: 'none' }}
        />
      )}
    </Group>
  );
}
export default memo(TabDragPreview);
