import { Tabs } from '@mantine/core';
import { memo, type ReactNode } from 'react';
import chrome from './chromeTab.module.css';
import classes from './SortableTab.module.css';
import { TAB_HEIGHT } from './tabConst';

/** Tab đứng cố định đầu dải: cùng khung với SortableTab nhưng không đóng, không kéo. */
function FixedTab({ id, label }: { id: string; label: ReactNode }) {
  return (
    <div className={`${classes.wrapper} ${chrome.fixed}`}>
      <Tabs.Tab value={id} className={`${chrome.tab} ${classes.tab}`} p="0.5rem" h={TAB_HEIGHT}>
        {label}
      </Tabs.Tab>
    </div>
  );
}
export default memo(FixedTab);
