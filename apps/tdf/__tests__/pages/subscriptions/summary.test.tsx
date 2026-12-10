import Summary from '@/pages/subscriptions/summary';
import { renderWithProviders } from '@/test/utils';

import { screen } from '@testing-library/react';

import { paymentConfig } from '../../mocks';
import { generalConfig } from '../../mocks/generalConfig';
import { subscriptionsConfig } from '../../mocks/subscriptions';

describe('Subscriptions Summary', () => {
  it('shows the summary heading', () => {
    renderWithProviders(
      <Summary
        subscriptionsConfig={subscriptionsConfig}
        generalConfig={generalConfig}
        paymentConfig={paymentConfig}
      />,
    );

    expect(
      screen.getByRole('heading', { name: /Summary/i }),
    ).toBeInTheDocument();
  });
});
