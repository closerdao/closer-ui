import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TRPCClientError } from '@trpc/client';

import { trpcMock } from '../../../test/trpcMock';
import { renderWithNextIntl } from '../../../test/utils';
import type { CryptoPaymentClaim } from '../../../types/stay';
import CryptoPaymentClaimsPanel from './cryptoPaymentClaimsPanel';

jest.mock('../../../utils/trpc', () =>
  require('../../../test/trpcMock').mockTrpcModule(),
);

const approveMutate = trpcMock.stay.approveCryptoClaim.mutate;
const rejectMutate = trpcMock.stay.rejectCryptoClaim.mutate;
const txHash = `0x${'c'.repeat(64)}`;

const claim = (over: Partial<CryptoPaymentClaim> = {}): CryptoPaymentClaim => ({
  txHash,
  status: 'pending',
  submittedAt: '2026-11-10T12:00:00.000Z',
  receivedAmount: 95,
  owedAmount: 100,
  exactMatch: false,
  sender: '0xsender',
  senderIsGuestWallet: true,
  blockTime: '2026-11-10T11:00:00.000Z',
  ...over,
});

const renderPanel = (
  claims: CryptoPaymentClaim[],
  onDone = jest.fn(),
  isAdmin = false,
) =>
  renderWithNextIntl(
    <CryptoPaymentClaimsPanel
      stayId="stay_1"
      claims={claims}
      currency="EUR"
      isAdmin={isAdmin}
      onDone={onDone}
    />,
  );

describe('Crypto payment claims (host)', () => {
  it('shows received vs owed, the shortfall, sender, block time and an explorer link', () => {
    renderPanel([claim()]);

    expect(screen.getByText(/Received .*95.*, owed .*100/)).toBeInTheDocument();
    expect(screen.getByText(/Short by .*5/)).toBeInTheDocument();
    expect(screen.getByText('From 0xsender')).toBeInTheDocument();
    expect(
      screen.queryByText("Not the wallet on the guest's profile"),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Sent 10\/11\/2026/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: txHash })).toHaveAttribute(
      'href',
      expect.stringMatching(new RegExp(`/tx/${txHash}$`)),
    );
  });

  it('marks an overpayment and a sender that is not the guest wallet', () => {
    renderPanel([claim({ receivedAmount: 120, senderIsGuestWallet: false })]);

    expect(screen.getByText(/Overpaid by .*20/)).toBeInTheDocument();
    expect(
      screen.getByText("Not the wallet on the guest's profile"),
    ).toBeInTheDocument();
  });

  it('says exact amount when received equals owed', () => {
    renderPanel([claim({ receivedAmount: 100, exactMatch: true })]);

    expect(screen.getByText('Exact amount')).toBeInTheDocument();
  });

  it('tells the host when the stay owes nothing now', () => {
    renderPanel([claim({ owedAmount: 0 })]);

    expect(
      screen.getByText('There is no money amount left to pay on this stay.'),
    ).toBeInTheDocument();
  });

  it('approves through stay.approveCryptoClaim without a note, then refreshes the stay', async () => {
    approveMutate.mockResolvedValue({ _id: 'stay_1' });
    const onDone = jest.fn();
    renderPanel([claim()], onDone);

    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(approveMutate).toHaveBeenCalledWith({ id: 'stay_1', txHash });
  });

  it("shows the server's message when approval is refused", async () => {
    const message =
      'This transaction is also claimed on another stay; an admin must decide.';
    approveMutate.mockRejectedValue(
      new TRPCClientError(message, {
        result: {
          error: {
            message,
            code: -32009,
            data: { code: 'CONFLICT', httpStatus: 409, zodError: null },
          },
        },
      }),
    );
    renderPanel([claim()]);

    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('rejects only with a reason, which goes to stay.rejectCryptoClaim', async () => {
    rejectMutate.mockResolvedValue({ _id: 'stay_1' });
    const onDone = jest.fn();
    renderPanel([claim()], onDone);

    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.type(
      screen.getByLabelText('Reason (the guest sees it)'),
      'Wrong network',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(rejectMutate).toHaveBeenCalledWith({
        id: 'stay_1',
        txHash,
        reason: 'Wrong network',
      }),
    );
    expect(onDone).toHaveBeenCalled();
  });

  it('lets only an admin approve a claim another stay also reports; a host can still reject', () => {
    const notice =
      'This transaction is also reported on another stay. Only an admin can approve it.';
    renderPanel([claim({ claimedElsewhere: true })]);

    expect(screen.getByText(notice)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeEnabled();
    cleanup();

    renderPanel([claim({ claimedElsewhere: true })], jest.fn(), true);

    expect(screen.getByText(notice)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();
  });

  it('shows nothing when no claim is pending', () => {
    const { container } = renderPanel([claim({ status: 'approved' })]);

    expect(container).toBeEmptyDOMElement();
  });
});
