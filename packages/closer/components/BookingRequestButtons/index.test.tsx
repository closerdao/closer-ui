import { fireEvent, screen } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import BookingRequestButtons from './index';

const guest = { _id: 'user-1', roles: ['member'] };

jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({ user: guest }),
}));

const baseProps = {
  _id: 'booking-1',
  createdBy: 'user-1',
  start: '2026-09-01',
  end: '2026-09-05',
  confirmBooking: jest.fn(),
  rejectBooking: jest.fn(),
};

describe('BookingRequestButtons draft cancellation', () => {
  it('lets the owner cancel a draft booking', () => {
    const onCancelDraft = jest.fn();
    renderWithNextIntl(
      <BookingRequestButtons
        {...baseProps}
        status="draft"
        onCancelDraft={onCancelDraft}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }));

    expect(onCancelDraft).toHaveBeenCalledTimes(1);
  });

  it('cancels a draft paid with credits or tokens too', () => {
    const onCancelDraft = jest.fn();
    renderWithNextIntl(
      <BookingRequestButtons
        {...baseProps}
        status="draft"
        isFiatBooking={false}
        onCancelDraft={onCancelDraft}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }));

    expect(onCancelDraft).toHaveBeenCalledTimes(1);
  });

  it('shows no cancel button on a draft when no handler is given', () => {
    renderWithNextIntl(<BookingRequestButtons {...baseProps} status="draft" />);

    expect(
      screen.queryByRole('button', { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
  });

  it('shows no cancel button on a draft belonging to someone else', () => {
    const onCancelDraft = jest.fn();
    renderWithNextIntl(
      <BookingRequestButtons
        {...baseProps}
        createdBy="someone-else"
        status="draft"
        onCancelDraft={onCancelDraft}
      />,
    );

    expect(
      screen.queryByRole('button', { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
  });
});

describe('BookingRequestButtons pay and cancel', () => {
  const confirmed = {
    ...baseProps,
    status: 'confirmed',
    end: '2099-01-05',
    guests: ['friend-1'],
  };
  const controls = () => ({
    pay: screen.queryByRole('button', { name: 'Pay' }),
    cancel: screen.queryByRole('button', { name: /cancel booking/i }),
  });

  it('gives the booker pay and cancel', () => {
    renderWithNextIntl(<BookingRequestButtons {...confirmed} />);

    expect(controls().pay).toBeInTheDocument();
    expect(controls().cancel).toBeInTheDocument();
  });

  it('gives a payer who did not book pay only', () => {
    renderWithNextIntl(
      <BookingRequestButtons
        {...confirmed}
        createdBy="booker-1"
        paidBy="user-1"
      />,
    );

    expect(controls().pay).toBeInTheDocument();
    expect(controls().cancel).not.toBeInTheDocument();
  });

  it('gives a friend on a friends booking pay only', () => {
    renderWithNextIntl(
      <BookingRequestButtons
        {...confirmed}
        createdBy="booker-1"
        guests={['user-1']}
        isFriendsBooking
      />,
    );

    expect(controls().pay).toBeInTheDocument();
    expect(controls().cancel).not.toBeInTheDocument();
  });

  it("gives a co-guest on another booker's stay neither", () => {
    renderWithNextIntl(
      <BookingRequestButtons
        {...confirmed}
        createdBy="booker-1"
        guests={['user-1']}
      />,
    );

    expect(controls().pay).not.toBeInTheDocument();
    expect(controls().cancel).not.toBeInTheDocument();
  });
});
