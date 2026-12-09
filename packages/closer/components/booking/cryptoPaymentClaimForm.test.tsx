import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TRPCClientError } from '@trpc/client';

import { trpcMock } from '../../test/trpcMock';
import { renderWithNextIntl } from '../../test/utils';
import type { CryptoPaymentClaim } from '../../types/stay';
import CryptoPaymentClaimForm from './cryptoPaymentClaimForm';

jest.mock('../../utils/trpc', () =>
  require('../../test/trpcMock').mockTrpcModule(),
);

const submitMutate = trpcMock.stay.submitCryptoClaim.mutate;
const txHash = `0x${'aB'.repeat(32)}`;
const label = 'Already paid in crypto? Paste the transaction hash';

const claim = (over: Partial<CryptoPaymentClaim>): CryptoPaymentClaim => ({
  txHash,
  status: 'pending',
  submittedAt: '2026-11-10T12:00:00.000Z',
  receivedAmount: 100,
  exactMatch: true,
  ...over,
});

const apiError = (message: string) =>
  new TRPCClientError(message, {
    result: {
      error: {
        message,
        code: -32600,
        data: { code: 'BAD_REQUEST', httpStatus: 400, zodError: null },
      },
    },
  });

const renderForm = (props: {
  claims?: CryptoPaymentClaim[];
  canSubmit?: boolean;
  onSubmitted?: () => void | Promise<void>;
}) =>
  renderWithNextIntl(
    <CryptoPaymentClaimForm
      stayId="stay_1"
      claims={props.claims ?? []}
      canSubmit={props.canSubmit ?? true}
      onSubmitted={props.onSubmitted ?? jest.fn()}
    />,
  );

describe('Crypto payment claim (guest)', () => {
  it('submits a valid hash through stay.submitCryptoClaim, then refreshes the stay', async () => {
    submitMutate.mockResolvedValue({ _id: 'stay_1' });
    const onSubmitted = jest.fn();
    renderForm({ onSubmitted });

    await userEvent.type(screen.getByLabelText(label), ` ${txHash} `);
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    expect(submitMutate).toHaveBeenCalledWith({ id: 'stay_1', txHash });
  });

  it('refuses anything but 0x and 64 hex characters before calling the API', async () => {
    renderForm({});

    await userEvent.type(screen.getByLabelText(label), '0x1234');
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(
      screen.getByText(/0x followed by 64 characters/),
    ).toBeInTheDocument();
    expect(submitMutate).not.toHaveBeenCalled();
  });

  it("shows the server's message", async () => {
    submitMutate.mockRejectedValue(
      apiError('Crypto payments in USDC are not set up for stays.'),
    );
    renderForm({});

    await userEvent.type(screen.getByLabelText(label), txHash);
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(
      await screen.findByText(
        'Crypto payments in USDC are not set up for stays.',
      ),
    ).toBeInTheDocument();
  });

  it('says the claim was submitted when only the stay refresh fails', async () => {
    submitMutate.mockResolvedValue({ _id: 'stay_1' });
    renderForm({ onSubmitted: () => Promise.reject(new Error('offline')) });

    await userEvent.type(screen.getByLabelText(label), txHash);
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(
      await screen.findByText(/Your transaction was submitted/),
    ).toBeInTheDocument();
  });

  it('lists each claim with its status and the reject reason, without the form once nothing is owed', () => {
    renderForm({
      canSubmit: false,
      claims: [
        claim({ status: 'pending' }),
        claim({ txHash: `0x${'1'.repeat(64)}`, status: 'approved' }),
        claim({
          txHash: `0x${'2'.repeat(64)}`,
          status: 'rejected',
          reason: 'Wrong network',
        }),
      ],
    });

    expect(
      screen.getByText('Waiting for the host to confirm'),
    ).toBeInTheDocument();
    expect(screen.getByText('Confirmed by the host')).toBeInTheDocument();
    expect(
      screen.getByText('Rejected by the host: Wrong network'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
  });
});
