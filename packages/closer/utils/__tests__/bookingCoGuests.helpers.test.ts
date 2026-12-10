import {
  appendBookingCoGuest,
  bookingUserIds,
  buildCreateStayGuestsPayload,
  canEditBookingCoGuests,
  canPayBooking,
  canViewBookingAsGuest,
  getBookingCoGuestIds,
  getBookingPayerToShow,
  getBookingStayingIds,
  getMaxBookingCoGuests,
  isBookingCoGuest,
  isBookingOwner,
  normalizeBookingGuests,
} from '../bookingCoGuests.helpers';

const booking = {
  createdBy: 'owner-1',
  paidBy: 'payer-1',
  guests: ['owner-1', 'guest-1', 'guest-2'],
};

describe('buildCreateStayGuestsPayload', () => {
  it('sends the picked co-guests as user ids', () => {
    expect(
      buildCreateStayGuestsPayload([{ _id: 'guest-1' }, { _id: 'guest-2' }]),
    ).toEqual({ guests: ['guest-1', 'guest-2'] });
  });

  it('drops duplicates and blanks', () => {
    expect(
      buildCreateStayGuestsPayload([
        { _id: 'guest-1' },
        { _id: 'guest-1' },
        { _id: '' },
      ]),
    ).toEqual({ guests: ['guest-1'] });
  });

  it('omits the key entirely when nobody was picked', () => {
    expect(buildCreateStayGuestsPayload([])).toEqual({});
    expect(buildCreateStayGuestsPayload(null)).toEqual({});
    expect(buildCreateStayGuestsPayload(undefined)).toEqual({});
  });
});

describe('normalizeBookingGuests', () => {
  it('drops blanks, duplicates and the booking owner', () => {
    expect(
      normalizeBookingGuests(
        ['guest-1', 'owner-1', 'guest-1', '', 'guest-2'],
        'owner-1',
      ),
    ).toEqual(['guest-1', 'guest-2']);
  });
});

describe('getBookingCoGuestIds', () => {
  it('returns guest ids except the owner', () => {
    expect(getBookingCoGuestIds(booking)).toEqual(['guest-1', 'guest-2']);
  });

  it('reads ids from immutable-like collections', () => {
    expect(
      getBookingCoGuestIds({
        createdBy: 'owner-1',
        guests: { toJS: () => ['guest-1', 'owner-1'] },
      }),
    ).toEqual(['guest-1']);
  });
});

const friendsBooking = {
  createdBy: 'owner-1',
  paidBy: 'friend-1',
  guests: ['friend-1', 'friend-2'],
  isFriendsBooking: true,
};

describe('getBookingStayingIds', () => {
  it('lists the booker, then co-guests, on a booking for themselves', () => {
    expect(getBookingStayingIds(booking)).toEqual([
      'owner-1',
      'guest-1',
      'guest-2',
    ]);
  });

  it('lists only the guests on a friends booking', () => {
    expect(getBookingStayingIds(friendsBooking)).toEqual([
      'friend-1',
      'friend-2',
    ]);
    expect(
      getBookingStayingIds({
        createdBy: 'owner-1',
        guests: ['owner-1'],
        isFriendsBooking: true,
      }),
    ).toEqual([]);
  });
});

describe('getBookingPayerToShow', () => {
  it('is blank when nobody is recorded as payer', () => {
    expect(
      getBookingPayerToShow({ ...friendsBooking, paidBy: null }),
    ).toBeNull();
  });

  it('skips a booker who paid for their own stay', () => {
    expect(
      getBookingPayerToShow({ createdBy: 'owner-1', paidBy: 'owner-1' }),
    ).toBeNull();
    expect(getBookingPayerToShow(booking)).toBe('payer-1');
  });

  it('names the payer on a friends booking, booker or friend', () => {
    expect(getBookingPayerToShow(friendsBooking)).toBe('friend-1');
    expect(
      getBookingPayerToShow({ ...friendsBooking, paidBy: 'owner-1' }),
    ).toBe('owner-1');
  });
});

describe('isBookingOwner', () => {
  it('matches the booker only, not the payer', () => {
    expect(isBookingOwner(booking, 'owner-1')).toBe(true);
    expect(isBookingOwner(booking, 'payer-1')).toBe(false);
    expect(isBookingOwner(booking, 'guest-1')).toBe(false);
    expect(isBookingOwner({ createdBy: null }, null)).toBe(false);
  });
});

describe('canPayBooking', () => {
  it('lets the booker and the payer pay', () => {
    expect(canPayBooking(booking, 'owner-1')).toBe(true);
    expect(canPayBooking(booking, 'payer-1')).toBe(true);
  });

  it('lets a friends booking guest pay, but not a co-guest', () => {
    expect(canPayBooking(friendsBooking, 'friend-2')).toBe(true);
    expect(canPayBooking(booking, 'guest-1')).toBe(false);
    expect(canPayBooking(friendsBooking, 'stranger')).toBe(false);
    expect(canPayBooking(friendsBooking, undefined)).toBe(false);
  });
});

describe('isBookingCoGuest', () => {
  it('is true only for listed guests who are not the booker', () => {
    expect(isBookingCoGuest(booking, 'guest-1')).toBe(true);
    expect(isBookingCoGuest(booking, 'owner-1')).toBe(false);
    expect(isBookingCoGuest(booking, 'payer-1')).toBe(false);
    expect(isBookingCoGuest(booking, 'stranger')).toBe(false);
  });

  it('treats a friend who paid as a guest, not the booker', () => {
    expect(isBookingCoGuest(friendsBooking, 'friend-1')).toBe(true);
  });
});

describe('canViewBookingAsGuest', () => {
  it('allows owners, payers and co-guests', () => {
    expect(canViewBookingAsGuest(booking, 'owner-1')).toBe(true);
    expect(canViewBookingAsGuest(booking, 'payer-1')).toBe(true);
    expect(canViewBookingAsGuest(booking, 'guest-2')).toBe(true);
    expect(canViewBookingAsGuest(booking, 'stranger')).toBe(false);
  });
});

describe('canEditBookingCoGuests', () => {
  it('allows the booker or a space host, not the payer', () => {
    expect(canEditBookingCoGuests(booking, 'owner-1')).toBe(true);
    expect(canEditBookingCoGuests(booking, 'payer-1')).toBe(false);
    expect(canEditBookingCoGuests(booking, 'guest-1')).toBe(false);
    expect(canEditBookingCoGuests(booking, 'guest-1', true)).toBe(true);
  });
});

describe('getMaxBookingCoGuests', () => {
  it('reserves one adult slot for the main guest', () => {
    expect(getMaxBookingCoGuests(1)).toBe(0);
    expect(getMaxBookingCoGuests(3)).toBe(2);
    expect(getMaxBookingCoGuests(undefined)).toBe(0);
  });
});

describe('appendBookingCoGuest', () => {
  it('appends onto the latest list so two rapid adds both stick', () => {
    const afterFirst = appendBookingCoGuest(
      ['guest-1'],
      'guest-2',
      'owner-1',
      3,
    );
    expect(afterFirst).toEqual(['guest-1', 'guest-2']);
    expect(
      appendBookingCoGuest(afterFirst ?? [], 'guest-3', 'owner-1', 4),
    ).toEqual(['guest-1', 'guest-2', 'guest-3']);
  });

  it('rejects duplicates, the owner, and adds past the adult cap', () => {
    expect(
      appendBookingCoGuest(['guest-1'], 'guest-1', 'owner-1', 3),
    ).toBeNull();
    expect(
      appendBookingCoGuest(['guest-1'], 'owner-1', 'owner-1', 3),
    ).toBeNull();
    expect(
      appendBookingCoGuest(['guest-1'], 'guest-2', 'owner-1', 2),
    ).toBeNull();
  });
});

describe('bookingUserIds', () => {
  it('collects creators, payers and co-guests once each', () => {
    expect(
      bookingUserIds([
        { createdBy: 'u1', paidBy: 'u2', guests: ['u1', 'u3'] },
        { createdBy: 'u2', paidBy: null, guests: null },
        { createdBy: 'u4', guests: ['u3', 'u5'] },
      ]),
    ).toEqual(['u1', 'u2', 'u3', 'u4', 'u5']);
  });
});
