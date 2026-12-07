import { user } from '@/__tests__/mocks';
import { renderWithAuth } from '@/test/utils';

import { screen } from '@testing-library/react';
import { trpcMock } from 'closer/test/trpcMock';

import AccountSettingsPage from '../../../pages/settings/account';

jest.mock('js-cookie', () => ({
  ...jest.requireActual('js-cookie'),
  get: () => '123456789',
}));
jest.mock('closer/utils/trpc', () =>
  require('closer/test/trpcMock').mockTrpcModule(),
);
beforeEach(() => {
  trpcMock.user.me.query.mockResolvedValue(user);
  trpcMock.meta.countries.query.mockResolvedValue([]);
});

describe('AccountSettingsPage', () => {
  it('should render the account fields', async () => {
    renderWithAuth(<AccountSettingsPage />);

    expect(await screen.findByText(/Account Information/)).toBeInTheDocument();
    expect(
      await screen.findByLabelText('Full name (or business name)'),
    ).toBeInTheDocument();
  });
});
