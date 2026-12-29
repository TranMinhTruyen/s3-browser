import { Tabs } from '@mantine/core';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import FixedTab from '@/components/tabs/FixedTab';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

describe('FixedTab', () => {
  it('is a selectable tab with its label and no close button', async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <Tabs value="other" onChange={onChange}>
        <Tabs.List>
          <FixedTab id="objects" label="Objects" />
        </Tabs.List>
      </Tabs>
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Objects' }));
    expect(onChange).toHaveBeenCalledWith('objects');
  });
});
