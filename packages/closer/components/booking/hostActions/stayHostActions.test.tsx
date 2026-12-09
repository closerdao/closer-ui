import { useState } from 'react';

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithNextIntl } from '../../../test/utils';
import type { HostChangeEntry, PriceLock } from '../../../types/stay';
import {
  adjustStayFiat,
  cancelStay,
  decideUnstakedNights,
  exemptStayFromAutoCancel,
  getHostNotes,
  getStayChanges,
  getStayStripeIntents,
  releaseStayModification,
  saveHostNote,
  setStayStatus,
  settleStayStripe,
} from '../../../utils/stays.api';
import HostNoteBadge from '../hostNoteBadge';
import HostChangeHint from './hostChangeHint';
import StayHostActions, { HostActionId } from './stayHostActions';

jest.mock('../../../utils/stays.api', () => ({
  ...jest.requireActual('../../../utils/stays.api'),
  setStayStatus: jest.fn(),
  cancelStay: jest.fn(),
  getStayChanges: jest.fn(),
  exemptStayFromAutoCancel: jest.fn(),
  getHostNotes: jest.fn(),
  saveHostNote: jest.fn(),
  getStayStripeIntents: jest.fn(),
  settleStayStripe: jest.fn(),
  releaseStayModification: jest.fn(),
  formatStayMoney: (money: { val: number; cur: string }) =>
    `${money.val} ${money.cur}`,
  adjustStayFiat: jest.fn(),
  decideUnstakedNights: jest.fn(),
}));

const mockedSetStatus = setStayStatus as jest.Mock;
const mockedCancel = cancelStay as jest.Mock;
const mockedChanges = getStayChanges as jest.Mock;
const mockedExempt = exemptStayFromAutoCancel as jest.Mock;
const mockedHostNotes = getHostNotes as jest.Mock;
const mockedSaveHostNote = saveHostNote as jest.Mock;
const mockedIntents = getStayStripeIntents as jest.Mock;
const mockedSettle = settleStayStripe as jest.Mock;
const mockedRelease = releaseStayModification as jest.Mock;
const mockedAdjust = adjustStayFiat as jest.Mock;
const mockedDecideUnstaked = decideUnstakedNights as jest.Mock;

const lockWith = (adjustment?: number) =>
  ({
    lines: {
      accommodation: { val: 300, cur: 'EUR' },
      ...(adjustment && {
        adjustment: { val: adjustment, cur: 'EUR', requested: adjustment },
      }),
    },
    total: { val: 300 + (adjustment ?? 0), cur: 'EUR' },
  }) as unknown as PriceLock;

const Harness = ({
  status = 'confirmed',
  pendingModificationStatus,
  priceLock = lockWith(),
  onStayChange = jest.fn(),
}: {
  status?: string;
  pendingModificationStatus?: string;
  priceLock?: PriceLock | null;
  onStayChange?: jest.Mock;
}) => {
  const [openAction, setOpenAction] = useState<HostActionId | null>(null);
  return (
    <StayHostActions
      stayId="stay_1"
      status={status}
      pendingModificationStatus={pendingModificationStatus}
      priceLock={priceLock ?? undefined}
      openAction={openAction}
      onOpenActionChange={setOpenAction}
      onStayChange={onStayChange}
    />
  );
};

const entry = (over: Partial<HostChangeEntry>): HostChangeEntry => ({
  at: '2026-09-20T10:00:00.000Z',
  by: { _id: 'host_1', screenname: 'Seed Host' },
  action: 'set-status',
  before: { status: 'confirmed' },
  after: { status: 'cancelled' },
  reason: 'Guest asked by phone',
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('StayHostActions', () => {
  it('sets a status with the reason the host gave, then refreshes the stay', async () => {
    const onStayChange = jest.fn();
    const updated = { _id: 'stay_1', status: 'pending' };
    mockedSetStatus.mockResolvedValue(updated);
    renderWithNextIntl(<Harness onStayChange={onStayChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Set status' }));

    const save = screen.getByRole('button', { name: 'Save' });
    await userEvent.selectOptions(
      screen.getByLabelText('New status'),
      'pending',
    );
    expect(save).toBeDisabled();

    await userEvent.type(
      screen.getByLabelText('Reason'),
      'Guest asked by phone',
    );
    await userEvent.click(save);

    await waitFor(() =>
      expect(mockedSetStatus).toHaveBeenCalledWith(
        'stay_1',
        'confirmed',
        'pending',
        'Guest asked by phone',
      ),
    );
    expect(onStayChange).toHaveBeenCalledWith(updated);
    await waitFor(() =>
      expect(screen.queryByLabelText('Reason')).not.toBeInTheDocument(),
    );
  });

  const chooseCancelled = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Set status' }));
    await userEvent.selectOptions(
      screen.getByLabelText('New status'),
      'cancelled',
    );
  };

  it('cancels through the cancel procedure with the reason once the host confirms', async () => {
    const onStayChange = jest.fn();
    const booking = { _id: 'stay_1', status: 'cancelled' };
    mockedCancel.mockResolvedValue({
      booking,
      refund: { refundVal: 50, stripe: { status: 'succeeded' } },
    });
    renderWithNextIntl(<Harness status="paid" onStayChange={onStayChange} />);

    await chooseCancelled();
    const save = screen.getByRole('button', { name: 'Save' });
    await userEvent.click(screen.getByLabelText(/This cannot be undone/));
    expect(save).toBeDisabled();

    await userEvent.type(
      screen.getByLabelText('Reason'),
      'Guest asked by email',
    );
    await userEvent.click(save);

    await waitFor(() =>
      expect(mockedCancel).toHaveBeenCalledWith(
        'stay_1',
        'Guest asked by email',
      ),
    );
    expect(mockedSetStatus).not.toHaveBeenCalled();
    expect(onStayChange).toHaveBeenCalledWith(booking);
    await waitFor(() =>
      expect(screen.queryByLabelText('New status')).not.toBeInTheDocument(),
    );
  });

  it('shows the API refusal of a cancel and keeps the modal open', async () => {
    mockedCancel.mockRejectedValue(
      new Error('A change to this stay is being settled.'),
    );
    renderWithNextIntl(<Harness status="paid" />);

    await chooseCancelled();
    await userEvent.click(screen.getByLabelText(/This cannot be undone/));
    await userEvent.type(screen.getByLabelText('Reason'), 'Overbooked');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('A change to this stay is being settled.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('New status')).toBeInTheDocument();
  });

  it('says so when the stay was cancelled but the refund failed', async () => {
    const onStayChange = jest.fn();
    const booking = { _id: 'stay_1', status: 'cancelled' };
    mockedCancel.mockResolvedValue({
      booking,
      refund: {
        refundVal: 50,
        stripe: { status: 'failed', error: 'card_declined' },
      },
    });
    renderWithNextIntl(<Harness status="paid" onStayChange={onStayChange} />);

    await chooseCancelled();
    await userEvent.click(screen.getByLabelText(/This cannot be undone/));
    await userEvent.type(screen.getByLabelText('Reason'), 'Overbooked');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(/the refund failed: card_declined/),
    ).toBeInTheDocument();
    expect(onStayChange).toHaveBeenCalledWith(booking);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('unticks the cancel confirm when the target status changes', async () => {
    renderWithNextIntl(<Harness status="confirmed" />);

    await chooseCancelled();
    await userEvent.click(screen.getByLabelText(/This cannot be undone/));
    await userEvent.selectOptions(
      screen.getByLabelText('New status'),
      'pending',
    );
    await userEvent.selectOptions(
      screen.getByLabelText('New status'),
      'cancelled',
    );

    expect(screen.getByLabelText(/This cannot be undone/)).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('a non-cancel target sets the status with the reason and asks no confirm', async () => {
    mockedSetStatus.mockResolvedValue({ _id: 'stay_1', status: 'pending' });
    renderWithNextIntl(<Harness status="confirmed" />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Set status' }));
    await userEvent.selectOptions(
      screen.getByLabelText('New status'),
      'pending',
    );

    expect(
      screen.queryByLabelText(/This cannot be undone/),
    ).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Reason'), 'Back to review');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockedSetStatus).toHaveBeenCalledWith(
        'stay_1',
        'confirmed',
        'pending',
        'Back to review',
      ),
    );
    expect(mockedCancel).not.toHaveBeenCalled();
  });

  it.each([
    ['pending-payment', ['', 'confirmed', 'cancelled']],
    ['confirmed', ['', 'pending', 'cancelled']],
    ['paid', ['', 'cancelled']],
  ])(
    'never offers paid or pending payment (from %s)',
    async (status, expected) => {
      renderWithNextIntl(<Harness status={status} />);

      await userEvent.click(
        screen.getByRole('button', { name: 'Host actions' }),
      );
      await userEvent.click(
        screen.getByRole('menuitem', { name: 'Set status' }),
      );

      const options = within(screen.getByLabelText('New status'))
        .getAllByRole('option')
        .map((option) => (option as HTMLOptionElement).value);
      expect(options).toEqual(expected);
    },
  );

  it('keeps the modal open and shows the server refusal', async () => {
    mockedSetStatus.mockRejectedValue(
      new Error('Illegal stay status transition'),
    );
    renderWithNextIntl(<Harness />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Set status' }));
    await userEvent.selectOptions(
      screen.getByLabelText('New status'),
      'pending',
    );
    await userEvent.type(screen.getByLabelText('Reason'), 'why');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Illegal stay status transition'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Reason')).toBeInTheDocument();
  });

  it('exempts a confirmed stay from auto-cancel with the reason the host gave', async () => {
    const onStayChange = jest.fn();
    const updated = { _id: 'stay_1', status: 'confirmed' };
    mockedExempt.mockResolvedValue(updated);
    renderWithNextIntl(<Harness onStayChange={onStayChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Do not auto-cancel' }),
    );
    await userEvent.type(
      screen.getByLabelText('Reason'),
      'Paying cash at the door',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockedExempt).toHaveBeenCalledWith(
        'stay_1',
        'Paying cash at the door',
      ),
    );
    expect(onStayChange).toHaveBeenCalledWith(updated);
  });

  it.each(['pending', 'paid', 'cancelled'])(
    'offers Do not auto-cancel only on confirmed stays (not %s)',
    async (status) => {
      renderWithNextIntl(<Harness status={status} />);

      await userEvent.click(
        screen.getByRole('button', { name: 'Host actions' }),
      );

      expect(
        screen.queryByRole('menuitem', { name: 'Do not auto-cancel' }),
      ).not.toBeInTheDocument();
    },
  );

  it('Adjust amount sends a waiver as a negative delta with the reason', async () => {
    const onStayChange = jest.fn();
    const updated = { _id: 'stay_1', status: 'paid' };
    mockedAdjust.mockResolvedValue(updated);
    renderWithNextIntl(
      <Harness priceLock={lockWith(-10)} onStayChange={onStayChange} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Adjust amount' }),
    );

    expect(screen.getByText(/Includes an adjustment of/)).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Save' });
    await userEvent.type(screen.getByLabelText('Amount (EUR)'), '20');
    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Reason'), 'Broken shower');
    await userEvent.click(save);

    await waitFor(() =>
      expect(mockedAdjust).toHaveBeenCalledWith('stay_1', -20, 'Broken shower'),
    );
    expect(onStayChange).toHaveBeenCalledWith(updated);
  });

  it('Adjust amount adds when the host picks Add', async () => {
    mockedAdjust.mockResolvedValue({ _id: 'stay_1' });
    renderWithNextIntl(<Harness />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Adjust amount' }),
    );
    await userEvent.selectOptions(screen.getByLabelText('Change'), 'add');
    await userEvent.type(screen.getByLabelText('Amount (EUR)'), '15.5');
    await userEvent.type(screen.getByLabelText('Reason'), 'Late checkout');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockedAdjust).toHaveBeenCalledWith(
        'stay_1',
        15.5,
        'Late checkout',
      ),
    );
  });

  const lockWithUnstakedNights = (waived: boolean) =>
    ({
      lines: {
        accommodation: { val: 0, cur: 'EUR' },
        adjustment: {
          val: waived ? 0 : 200,
          cur: 'EUR',
          requested: 0,
          unstakedNights: {
            nights: [
              [2026, 267],
              [2026, 268],
            ],
            val: 200,
            cur: 'EUR',
            tokens: { val: 2, cur: 'TDF' },
            waived,
          },
        },
      },
      total: { val: waived ? 0 : 200, cur: 'EUR' },
    }) as unknown as PriceLock;

  it('Unstaked token nights waives them with the reason', async () => {
    const onStayChange = jest.fn();
    const updated = { _id: 'stay_1', status: 'paid' };
    mockedDecideUnstaked.mockResolvedValue(updated);
    renderWithNextIntl(
      <Harness
        priceLock={lockWithUnstakedNights(false)}
        onStayChange={onStayChange}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Unstaked token nights' }),
    );

    expect(
      screen.getByText(/Sep 24, Sep 25 passed their staking deadline/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Decision')).toHaveValue('waive');
    await userEvent.type(screen.getByLabelText('Reason'), 'Wallet outage');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockedDecideUnstaked).toHaveBeenCalledWith(
        'stay_1',
        'waive',
        'Wallet outage',
      ),
    );
    expect(onStayChange).toHaveBeenCalledWith(updated);
  });

  it('Unstaked token nights offers to owe them again once waived', async () => {
    renderWithNextIntl(<Harness priceLock={lockWithUnstakedNights(true)} />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Unstaked token nights' }),
    );

    expect(screen.getByLabelText('Decision')).toHaveValue('owe');
  });

  it('offers Unstaked token nights only when nights were converted', async () => {
    renderWithNextIntl(<Harness />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));

    expect(
      screen.queryByRole('menuitem', { name: 'Unstaked token nights' }),
    ).not.toBeInTheDocument();
  });

  it('offers no Adjust amount on a legacy stay without a price lock', async () => {
    renderWithNextIntl(<Harness priceLock={null} />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));

    expect(
      screen.queryByRole('menuitem', { name: 'Adjust amount' }),
    ).not.toBeInTheDocument();
  });

  it('History shows adjustment amounts as money', async () => {
    mockedChanges.mockResolvedValue({
      total: 1,
      page: 1,
      limit: 20,
      entries: [
        entry({
          action: 'adjust-fiat',
          before: {
            adjustment: { val: 0, cur: 'EUR' },
            total: { val: 300, cur: 'EUR' },
          },
          after: {
            adjustment: { val: -20, cur: 'EUR' },
            total: { val: 280, cur: 'EUR' },
          },
          reason: 'Broken shower',
        }),
      ],
    });
    renderWithNextIntl(<Harness />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'History' }));

    expect(
      await screen.findByText('adjustment: 0 EUR → -20 EUR'),
    ).toBeInTheDocument();
    expect(screen.getByText('total: 300 EUR → 280 EUR')).toBeInTheDocument();
    expect(screen.getByText('Adjust amount')).toBeInTheDocument();
  });

  it('History lists each change with who, what and why, and pages', async () => {
    mockedChanges
      .mockResolvedValueOnce({
        total: 2,
        page: 1,
        limit: 1,
        entries: [entry({})],
      })
      .mockResolvedValueOnce({
        total: 2,
        page: 2,
        limit: 1,
        entries: [
          entry({
            by: { _id: 'admin_1', screenname: 'Seed Admin' },
            action: 'edit-guest-note',
            before: { message: 'tent' },
            after: { message: 'van' },
            reason: undefined,
          }),
        ],
      });
    renderWithNextIntl(<Harness />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'History' }));

    expect(
      await screen.findByText('status: confirmed → cancelled'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Reason: Guest asked by phone'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Seed Host/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findByText('message: tent → van')).toBeInTheDocument();
    expect(screen.getByText('Edit guest note')).toBeInTheDocument();
    expect(mockedChanges).toHaveBeenLastCalledWith('stay_1', 2);
    expect(
      screen.queryByRole('button', { name: 'Load more' }),
    ).not.toBeInTheDocument();
  });

  it('Notes edits the current host note with no reason asked, then refreshes the stay', async () => {
    const onStayChange = jest.fn();
    mockedHostNotes.mockResolvedValue({
      stay_1: {
        text: 'Booked for 2',
        updatedBy: 'host_1',
        updatedAt: '2026-09-20T10:00:00.000Z',
      },
    });
    mockedSaveHostNote.mockResolvedValue({
      text: 'Booked for 2, 2nd on the 12th',
    });
    renderWithNextIntl(<Harness onStayChange={onStayChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Host note' }));

    const note = screen.getByLabelText('Host note');
    await waitFor(() => expect(note).toHaveValue('Booked for 2'));
    expect(mockedHostNotes).toHaveBeenCalledWith(['stay_1']);
    expect(screen.queryByLabelText('Reason')).not.toBeInTheDocument();

    await userEvent.type(note, ', 2nd on the 12th');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockedSaveHostNote).toHaveBeenCalledWith(
        'stay_1',
        'Booked for 2, 2nd on the 12th',
        '2026-09-20T10:00:00.000Z',
      ),
    );
    expect(onStayChange).toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByLabelText('Host note')).not.toBeInTheDocument(),
    );
  });

  it('Notes keeps the modal open and says so when the note changed since it was opened', async () => {
    mockedHostNotes.mockResolvedValue({});
    mockedSaveHostNote.mockRejectedValue(
      new Error(
        'This note changed since you opened it. Reload to see it, then edit again.',
      ),
    );
    renderWithNextIntl(<Harness />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Host note' }));
    const note = screen.getByLabelText('Host note');
    await waitFor(() => expect(note).toBeEnabled());
    await userEvent.type(note, 'mine');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(mockedSaveHostNote).toHaveBeenCalledWith('stay_1', 'mine', null);
    expect(
      await screen.findByText(/changed since you opened it/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Host note')).toBeInTheDocument();
  });

  it('Notes says the note failed to load and keeps saving off', async () => {
    mockedHostNotes.mockRejectedValue(new Error('Could not load host notes'));
    renderWithNextIntl(<Harness />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Host note' }));

    expect(
      await screen.findByText('Could not load host notes'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Host note')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(mockedSaveHostNote).not.toHaveBeenCalled();
  });

  it('Sync with Stripe shows what Stripe holds, then settles with the reason', async () => {
    const onStayChange = jest.fn();
    const paid = { _id: 'stay_1', status: 'paid' };
    mockedIntents.mockResolvedValue([
      {
        id: 'pi_new',
        status: 'succeeded',
        amount: { val: 160, cur: 'EUR' },
        created: '2026-09-20T10:00:00.000Z',
        action: 'settle',
        reason: null,
      },
      {
        id: 'pi_done',
        status: 'succeeded',
        amount: { val: 40, cur: 'EUR' },
        created: '2026-09-19T10:00:00.000Z',
        action: 'none',
        reason: 'already_settled',
      },
      {
        id: 'pi_refunded',
        status: 'succeeded',
        amount: { val: 80, cur: 'EUR' },
        created: '2026-09-18T10:00:00.000Z',
        action: 'none',
        reason: 'intent_refunded',
      },
    ]);
    mockedSettle.mockResolvedValue(paid);
    renderWithNextIntl(<Harness onStayChange={onStayChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Sync with Stripe' }),
    );

    expect(await screen.findByText('pi_new')).toBeInTheDocument();
    expect(screen.getByText('160 EUR')).toBeInTheDocument();
    expect(
      screen.getByText('succeeded · will be recorded as paid'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('succeeded · already recorded'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('succeeded · refunded in Stripe, will not be recorded'),
    ).toBeInTheDocument();
    expect(mockedSettle).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Reason'), 'Guest closed tab');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockedSettle).toHaveBeenCalledWith('stay_1', 'Guest closed tab'),
    );
    expect(onStayChange).toHaveBeenCalledWith(paid);
  });

  it('Sync with Stripe cannot save when there is nothing to settle', async () => {
    mockedIntents.mockResolvedValue([]);
    renderWithNextIntl(<Harness />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Sync with Stripe' }),
    );

    expect(
      await screen.findByText('Stripe has no payments for this stay.'),
    ).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Reason'), 'Check');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('offers Clear stuck hold only while a change is stuck settling', async () => {
    const onStayChange = jest.fn();
    const released = { _id: 'stay_1', status: 'paid' };
    mockedRelease.mockResolvedValue(released);
    const { unmount } = renderWithNextIntl(
      <Harness pendingModificationStatus="pending-payment" />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    expect(
      screen.queryByRole('menuitem', { name: 'Clear stuck hold' }),
    ).not.toBeInTheDocument();
    unmount();

    renderWithNextIntl(
      <Harness
        pendingModificationStatus="settling"
        onStayChange={onStayChange}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Clear stuck hold' }),
    );
    await userEvent.type(screen.getByLabelText('Reason'), 'Stuck for a day');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockedRelease).toHaveBeenCalledWith('stay_1', 'Stuck for a day'),
    );
    expect(onStayChange).toHaveBeenCalledWith(released);
  });

  it('History says so when there is nothing yet', async () => {
    mockedChanges.mockResolvedValue({
      total: 0,
      page: 1,
      limit: 20,
      entries: [],
    });
    renderWithNextIntl(<Harness />);

    await userEvent.click(screen.getByRole('button', { name: 'Host actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'History' }));

    expect(await screen.findByText('No host changes yet.')).toBeInTheDocument();
  });
});

describe('HostNoteBadge', () => {
  it('renders nothing without a note', () => {
    const { container } = renderWithNextIntl(<HostNoteBadge note={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the note text', () => {
    renderWithNextIntl(
      <HostNoteBadge
        note={{ text: 'Late arrival', updatedBy: null, updatedAt: null }}
      />,
    );
    expect(screen.getByTestId('host-note-badge')).toHaveTextContent(
      'Late arrival',
    );
  });
});

describe('HostChangeHint', () => {
  it('renders nothing for an empty log', () => {
    const { container } = renderWithNextIntl(
      <HostChangeHint latest={null} onOpenHistory={jest.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('names who changed the stay and what, and opens History', async () => {
    const onOpenHistory = jest.fn();
    renderWithNextIntl(
      <HostChangeHint latest={entry({})} onOpenHistory={onOpenHistory} />,
    );

    const hint = screen.getByRole('button', {
      name: /^Last changed by Seed Host, .* ago — Set status$/,
    });
    await userEvent.click(hint);
    expect(onOpenHistory).toHaveBeenCalled();
  });
});
