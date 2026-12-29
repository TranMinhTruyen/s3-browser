import { Text, Tooltip } from '@mantine/core';
import { act, screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

describe('renderWithProviders', () => {
  it('renders children inside the providers', () => {
    renderWithProviders(<Text>hello</Text>);
    expect(screen.getByText('hello')).toBeInTheDocument();
  });

  it('keeps a tooltip visible once its position is computed', async () => {
    renderWithProviders(
      <Tooltip label="tip" opened>
        <Text>target</Text>
      </Tooltip>
    );
    await act(async () => {});
    expect(screen.getByRole('tooltip')).toHaveTextContent('tip');
  });
});
