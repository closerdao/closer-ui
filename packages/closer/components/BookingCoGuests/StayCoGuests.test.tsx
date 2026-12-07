import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';

import messages from '../../locales/base-en.json';
import { trpcMock } from '../../test/trpcMock';
import { fetchUsersByIds } from '../../utils/village.utils';
import StayCoGuests from './StayCoGuests';

jest.mock('../../utils/trpc', () =>
  require('../../test/trpcMock').mockTrpcModule(),
);
jest.mock('../../utils/village.utils', () => ({ fetchUsersByIds: jest.fn() }));

it('removes the co-guest it was asked to remove', async () => {
  (fetchUsersByIds as jest.Mock).mockResolvedValue([
    { _id: 'u2', screenname: 'Ana' },
  ]);
  trpcMock.stay.removeGuestById.mutate.mockResolvedValue({ _id: 's1' });

  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <StayCoGuests stayId="s1" createdBy="u1" guestIds={['u2']} canEdit />
    </NextIntlClientProvider>,
  );
  await userEvent.click(await screen.findByTitle('Remove co-guest'));

  await waitFor(() =>
    expect(trpcMock.stay.removeGuestById.mutate).toHaveBeenCalledWith({
      id: 's1',
      userId: 'u2',
    }),
  );
});
