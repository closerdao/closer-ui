import {
  friendEmailsError,
  isFriendEmail,
  normalizeEmail,
} from '../bookingUtils';

describe('normalizeEmail', () => {
  it('trims and lower-cases', () => {
    expect(normalizeEmail('  Ada@Example.COM ')).toBe('ada@example.com');
    expect(normalizeEmail(undefined)).toBe('');
  });
});

describe('isFriendEmail', () => {
  it('finds the email whatever its case, in a list or a comma string', () => {
    expect(isFriendEmail(['Ada@Example.com'], 'ada@example.com')).toBe(true);
    expect(isFriendEmail('bob@x.io, ADA@x.io', 'ada@x.io ')).toBe(true);
  });

  it('matches whole addresses only', () => {
    expect(isFriendEmail('ada@x.io.pt', 'ada@x.io')).toBe(false);
    expect(isFriendEmail(['ada@x.io'], '')).toBe(false);
    expect(isFriendEmail(undefined, 'ada@x.io')).toBe(false);
  });
});

describe('friendEmailsError', () => {
  it('lets one email per adult or fewer through', () => {
    expect(friendEmailsError(['a@x.io'], 1, 'me@x.io')).toBeNull();
    expect(friendEmailsError(['a@x.io'], 2, 'me@x.io')).toBeNull();
  });

  it('needs at least one email', () => {
    expect(friendEmailsError([], 1, 'me@x.io')).toBe(
      'friends_booking_emails_required',
    );
  });

  it('refuses more emails than adults', () => {
    expect(friendEmailsError(['a@x.io', 'b@x.io'], 1, 'me@x.io')).toBe(
      'friends_booking_too_many_emails',
    );
  });

  it("refuses the booker's own email", () => {
    expect(friendEmailsError(['a@x.io', 'Me@X.io'], 2, 'me@x.io')).toBe(
      'friends_booking_own_email',
    );
  });
});
