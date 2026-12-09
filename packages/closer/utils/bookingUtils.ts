import type { StayFriendEmails } from '../types/stay';

/**
 * Normalizes isFriendsBooking value from string or boolean to boolean
 * @param value - The value to normalize (can be string 'true'/'false', string array, or boolean)
 * @returns boolean - The normalized boolean value
 */
export const normalizeIsFriendsBooking = (
  value: string | string[] | boolean | undefined,
): boolean => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    return value.toLowerCase() === 'true';
  }

  if (Array.isArray(value) && value.length > 0) {
    return value[0].toLowerCase() === 'true';
  }

  return false;
};

/**
 * Converts isFriendsBooking to string for URL parameters
 * @param value - The boolean value to convert
 * @returns string - The string representation ('true' or 'false')
 */
export const isFriendsBookingToString = (
  value: boolean | undefined,
): string => {
  return value ? 'true' : 'false';
};

/** Accepts a list or a comma-separated string, since legacy records and URLs use the latter. */
export const toTrimmedList = (
  value: string | string[] | null | undefined,
): string[] =>
  (Array.isArray(value) ? value : (value ?? '').split(','))
    .map((item) => String(item).trim())
    .filter(Boolean);

export const friendEmailsToList = (
  value: StayFriendEmails | null | undefined,
): string[] => toTrimmedList(value);

export const normalizeEmail = (email: string | null | undefined): string =>
  (email ?? '').trim().toLowerCase();

export const isFriendEmail = (
  friendEmails: StayFriendEmails | null | undefined,
  email: string | null | undefined,
): boolean =>
  !!normalizeEmail(email) &&
  friendEmailsToList(friendEmails).some(
    (friendEmail) => normalizeEmail(friendEmail) === normalizeEmail(email),
  );

// The locale key of what stops this friends booking, or null when it may go ahead.
export const friendEmailsError = (
  emails: string[],
  adults: number,
  bookerEmail: string | null | undefined,
):
  | 'friends_booking_emails_required'
  | 'friends_booking_too_many_emails'
  | 'friends_booking_own_email'
  | null => {
  if (emails.length === 0) return 'friends_booking_emails_required';
  if (isFriendEmail(emails, bookerEmail)) return 'friends_booking_own_email';
  if (emails.length > adults) return 'friends_booking_too_many_emails';
  return null;
};
