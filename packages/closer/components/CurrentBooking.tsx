import { useEffect, useState } from 'react';

import dayjs from 'dayjs';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';
import type { Map as ImmutableMap } from 'immutable';
import { ExternalLink, StickyNote } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { BOOKINGS_PER_PAGE, MAX_LISTINGS_TO_FETCH } from '../constants';
import { useAuth } from '../contexts/auth';
import type { User } from '../contexts/auth/types';
import { usePlatform } from '../contexts/platform';
import { useDebounce } from '../hooks/useDebounce';
import { useHostNotes } from '../hooks/useHostNotes';
import { isStayCheckedIn, isStayCheckedOut } from '../utils/booking.helpers';
import { matchesBookingSearchTerm } from '../utils/bookingSearch.helpers';
import { loadBookingsInRange } from '../utils/bookings';
import { cdn } from '../utils/cdn';
import { storeVolunteersByIds } from '../utils/community';
import { storeEventsByIds } from '../utils/events';
import { priceFormat } from '../utils/helpers';
import { useListings } from '../utils/listings';
import { POSTHOG_NO_CAPTURE_CLASS } from '../utils/posthog';
import { loadUsers } from '../utils/users';
import BookingsSearchBar from './BookingsSearchBar';
import Pagination from './Pagination';
import HostNoteBadge from './booking/hostNoteBadge';
import {
  Button,
  Heading,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui';
import LinkButton from './ui/LinkButton';

dayjs.extend(isSameOrBefore);

const MAX_USERS_TO_FETCH = 2000;

const allListingsFilter = { where: {}, limit: MAX_LISTINGS_TO_FETCH };

type StoreRecord = ImmutableMap<string, any>;

interface CurrentBookingRow {
  _id: string;
  start: number;
  end: number;
  adults: number;
  children: number;
  infants: number;
  listingName: string;
  userId?: string;
  guestName?: string;
  guestEmail?: string;
  guests: string[];
  // The row never copies paidBy, so this is always undefined.
  paidBy?: undefined;
  doesNeedPickup: boolean;
  doesNeedSeparateBeds: boolean;
  status: string;
  checkedIn: string | null;
  checkedOut: string | null;
  eventId?: string;
  volunteerId?: string;
  duration: number;
  isHourly: boolean;
  totalAmount?: { val?: number; cur?: string } | null;
  totalCurrency: string;
  message: string;
}

interface Props {
  leftAfter: Date;
  arriveBefore: Date;
  bookingConfig?: { pickUpEnabled?: boolean } | null;
}

const CurrentBooking = ({ leftAfter, arriveBefore, bookingConfig }: Props) => {
  const t = useTranslations();

  const { platform } = usePlatform();
  const { user } = useAuth();

  const [loading, setLoading] = useState(false);
  const [isHerePage, setIsHerePage] = useState(1);
  const [willArrivePage, setWillArrivePage] = useState(1);
  const [justLeftPage, setJustLeftPage] = useState(1);
  const [loadingBookings, setLoadingBookings] = useState<
    Record<string, boolean>
  >({});
  const [users, setUsers] = useState<User[] | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearchTerm = useDebounce(searchTerm.trim(), 300);
  const filter = {
    where: {
      status: { $in: ['paid', 'checked-in', 'checked-out'] },
      start: { $lte: arriveBefore },
      end: { $gte: leftAfter },
    },
    limit: MAX_USERS_TO_FETCH,
  };

  const bookings = platform.booking.find(filter);

  const eventIds =
    bookings &&
    bookings
      .map((b: StoreRecord) => b.get('eventId'))
      .filter(Boolean)
      .toJS();
  const volunteerIds =
    bookings &&
    bookings
      .map((b: StoreRecord) => b.get('volunteerId'))
      .filter(Boolean)
      .toJS();

  const listings = useListings(platform, allListingsFilter);

  const error = bookings && bookings.get('error');

  const booked: CurrentBookingRow[] =
    bookings && bookings.size > 0
      ? bookings
          .map((b: StoreRecord): CurrentBookingRow => {
            const adults = b.get('adults') ?? 0;
            const children = b.get('children') ?? 0;
            const infants = b.get('infants') ?? 0;
            const start = Date.parse(b.get('start'));
            const end = Date.parse(b.get('end'));
            const doesNeedPickup = b.get('doesNeedPickup') ?? false;
            const doesNeedSeparateBeds = b.get('doesNeedSeparateBeds') ?? false;
            const status = b.get('status') ?? 'unknown';
            const checkedIn = b.get('checkedIn') || null;
            const checkedOut = b.get('checkedOut') || null;
            const eventId = b.get('eventId');
            const volunteerId = b.get('volunteerId');
            const duration = b.get('duration') ?? 0;

            const listingId = b.get('listing');
            const listing = listings?.find(
              (listing: StoreRecord) => listing.get('_id') === listingId,
            );
            const isHourly = listing?.get('priceDuration') === 'hour';
            const listingName = listing?.get('name') || t('no_listing_type');

            const userId = b.get('createdBy');
            const guest = users?.find((u) => u._id?.toString() === userId);
            const guests = b.get('guests')?.toJS
              ? b.get('guests').toJS()
              : b.get('guests') || [];

            // let user =
            //   allUsers && allUsers.find((user) => user.get('_id') === userId);

            // const paidBy = b.get('paidBy');

            // let payer =
            //   paidBy &&
            //   allUsers &&
            //   allUsers.find((user) => user.get('_id') === paidBy);

            // const userToShow = payer || user;

            // const userInfo = userToShow && {
            //   name:
            //     userToShow.get('screenname') ||
            //     userToShow.get('name') ||
            //     userToShow.get('email') ||
            //     'User',
            //   photo: userToShow.get('photo'),
            //   preferences: userToShow.get('preferences'),
            //   email: userToShow.get('email'),
            //   _id: userToShow.get('_id'),
            // };

            const rentalFiat = b.get('rentalFiat');
            // const utilityFiat = b.get('utilityFiat');
            // const foodFiat = b.get('foodFiat');
            // const eventFiat = b.get('eventFiat');

            const totalAmount = b.get('total');
            const message = b.get('message') || '';

            const totalCurrency = rentalFiat?.cur || 'EUR';

            return {
              _id: b.get('_id'),
              start,
              end,
              adults,
              children,
              infants,
              listingName,
              // userInfo,
              userId,
              guestName: guest?.screenname,
              guestEmail: guest?.email,
              guests,
              // paidBy,
              doesNeedPickup,
              doesNeedSeparateBeds,
              status,
              checkedIn,
              checkedOut,
              eventId,
              volunteerId,
              duration,
              isHourly,
              totalAmount,
              totalCurrency,
              message,
            };
          })
          .toJS()
      : [];

  const { hostNotes } = useHostNotes(booked.map((b) => b._id));

  const searched = booked.filter((b) =>
    matchesBookingSearchTerm(b, debouncedSearchTerm),
  );

  const current = Date.now();
  const justLeft = searched.filter((b) => b.end < current);
  const isHere = searched.filter((b) => b.end >= current && b.start <= current);
  const willArrive = searched.filter((b) => b.start > current);

  const loadData = async () => {
    try {
      setLoading(true);

      // First load bookings to get user IDs
      const bookingsResult = await loadBookingsInRange(platform, filter);

      const bookingResultObj = bookingsResult?.results?.toJS();

      const userIds = new Set<string>();
      if (bookingResultObj) {
        bookingResultObj.forEach(
          (booking: {
            createdBy?: string;
            paidBy?: string;
            guests?: string[];
          }) => {
            const createdBy = booking.createdBy;
            const paidBy = booking.paidBy;
            if (createdBy) userIds.add(createdBy);
            if (paidBy) userIds.add(paidBy);
            const guests = booking.guests || [];
            guests.forEach((id) => {
              if (id) userIds.add(id);
            });
          },
        );
      }

      // Create user filter for specific users
      const userFilter =
        userIds.size > 0
          ? {
              where: {
                _id: { $in: Array.from(userIds) },
              },
              limit: MAX_USERS_TO_FETCH,
            }
          : { limit: MAX_USERS_TO_FETCH };

      const res = await loadUsers(platform, userFilter);

      setUsers(res?.results?.toJS());

      await Promise.all([
        loadUsers(platform, userFilter),
        ...(eventIds?.length > 0 ? [storeEventsByIds(platform, eventIds)] : []),
        ...(volunteerIds?.length > 0
          ? [storeVolunteersByIds(platform, volunteerIds)]
          : []),
      ]);
    } catch (err) {
      console.log('Error loading data...');
      console.log(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [leftAfter, arriveBefore]);

  // A narrowed result set can be shorter than the page the user was on.
  useEffect(() => {
    setIsHerePage(1);
    setWillArrivePage(1);
    setJustLeftPage(1);
  }, [debouncedSearchTerm]);

  const formatDate = (date: number) => {
    return dayjs(date).format('DD/MM/YYYY');
  };

  const getStatusBadge = (status: string) => {
    const statusColors: Record<string, string> = {
      paid: 'bg-green-100 text-green-800',
      'checked-in': 'bg-blue-100 text-blue-800',
      'checked-out': 'bg-gray-100 text-gray-800',
      confirmed: 'bg-yellow-100 text-yellow-800',
      pending: 'bg-orange-100 text-orange-800',
    };

    return (
      <span
        className={`px-2 py-1 text-xs font-medium rounded-full ${
          statusColors[status] || 'bg-gray-100 text-gray-800'
        }`}
      >
        {status}
      </span>
    );
  };

  const checkInBooking = async (bookingId: string) => {
    try {
      setLoadingBookings((prev) => ({ ...prev, [bookingId]: true }));
      await platform.bookings.checkIn(bookingId);
    } catch (error) {
      console.error(error);
    } finally {
      setLoadingBookings((prev) => ({ ...prev, [bookingId]: false }));
    }
  };

  const checkOutBooking = async (bookingId: string) => {
    try {
      setLoadingBookings((prev) => ({ ...prev, [bookingId]: true }));
      await platform.bookings.checkOut(bookingId);
    } catch (error) {
      console.error(error);
    } finally {
      setLoadingBookings((prev) => ({ ...prev, [bookingId]: false }));
    }
  };

  const renderBookingsTable = (
    bookings: CurrentBookingRow[],
    title: string,
    count: number,
  ) => (
    <div className="mb-8">
      <Heading level={2} className="border-b pb-4 mb-4">
        {count} {title}
      </Heading>

      {!count ? (
        <p className="mt-4">{t('no_bookings')}</p>
      ) : (
        <div className="overflow-x-auto">
          <Table className="w-full min-w-max">
            <TableHeader>
              <TableRow>
                <TableHead>{t('current_booking_table_guest')}</TableHead>
                <TableHead>{t('current_booking_table_listing')}</TableHead>
                <TableHead>{t('current_booking_table_check_in')}</TableHead>
                <TableHead>{t('current_booking_table_check_out')}</TableHead>
                <TableHead>{t('current_booking_table_guests')}</TableHead>
                <TableHead>{t('current_booking_table_duration')}</TableHead>
                <TableHead>{t('current_booking_table_status')}</TableHead>
                <TableHead>{t('current_booking_table_total')}</TableHead>
                {bookingConfig?.pickUpEnabled && (
                  <TableHead>{t('current_booking_table_pickup')}</TableHead>
                )}
                <TableHead>
                  {t('current_booking_table_separate_beds')}
                </TableHead>
                <TableHead>{t('current_booking_table_actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bookings.map((b) => {
                const currentEvent = platform.event.findOne(b.eventId);
                const currentVolunteer = platform.volunteer.findOne(
                  b.volunteerId,
                );

                const isSpaceHost = user?.roles.includes('space-host');
                const isOwnBooking =
                  b.userId === user?._id || b.paidBy === user?._id;
                const isPaidBooking =
                  b.status === 'paid' ||
                  b.status === 'credits-paid' ||
                  b.status === 'tokens-staked';
                const isLoading = loadingBookings[b._id];
                const isCheckedIn = isStayCheckedIn(b);
                const isCheckedOut = isStayCheckedOut(b);

                const userInfo = users?.find(
                  (user) => user._id.toString() === b.userId,
                );

                const guestInfos = (b.guests || [])
                  .filter((guestId) => guestId && guestId !== b.userId)
                  .map((guestId) =>
                    users?.find((listed) => listed._id.toString() === guestId),
                  )
                  .filter((guest): guest is User => Boolean(guest))
                  .map((guest) => ({
                    name: guest.screenname || t('current_booking_unknown_user'),
                    id: guest._id,
                  }));

                return (
                  <TableRow
                    key={b._id}
                    className={`${
                      title === t('current_bookings_people_here') &&
                      !isCheckedIn
                        ? 'bg-red-100'
                        : title === t('current_bookings_just_left') &&
                            !isCheckedOut
                          ? 'bg-red-100'
                          : ''
                    }`}
                  >
                    <TableCell className="whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {userInfo?.photo && (
                          <img
                            src={`${cdn}${userInfo.photo}-profile-sm.jpg`}
                            alt={userInfo.screenname}
                            className="w-6 h-6 rounded-full flex-shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div
                            className={`font-medium truncate ${POSTHOG_NO_CAPTURE_CLASS}`}
                            data-ph-mask
                          >
                            <LinkButton
                              target="_blank"
                              className="w-fit h-fit py-0 px-1 text-xs min-h-0"
                              href={`/members/${userInfo?._id}`}
                            >
                              {userInfo?.screenname ||
                                t('current_booking_unknown_user')}
                            </LinkButton>
                          </div>
                          {userInfo?.email && (
                            <div
                              className={`text-xs text-gray-500 truncate ${POSTHOG_NO_CAPTURE_CLASS}`}
                              data-ph-mask
                            >
                              {userInfo.email}
                            </div>
                          )}
                          {b.message && (
                            <div
                              className="mt-1 flex max-w-[16rem] items-center gap-1 text-xs text-gray-500"
                              title={b.message}
                            >
                              <StickyNote
                                size={12}
                                className="shrink-0"
                                aria-label={t('booking_guest_note_title')}
                              />
                              <span className="truncate">{b.message}</span>
                            </div>
                          )}
                          <HostNoteBadge
                            note={hostNotes[b._id]}
                            className="mt-1"
                          />
                        </div>
                      </div>
                      {guestInfos.length > 0 && (
                        <div
                          className={`mt-1 flex flex-col gap-1 ${POSTHOG_NO_CAPTURE_CLASS}`}
                          data-ph-mask
                        >
                          {guestInfos.map((guest) => (
                            <LinkButton
                              target="_blank"
                              className="w-fit h-fit py-0 px-1 text-xs min-h-0"
                              href={`/members/${guest.id || ''}`}
                              key={guest.id}
                            >
                              {guest.name}
                            </LinkButton>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div>
                        <div className="font-medium truncate">
                          {b.listingName}
                        </div>
                        {currentEvent && (
                          <div className="text-xs text-gray-500 truncate">
                            {t('current_booking_event_label')}{' '}
                            {currentEvent.get('name')}
                          </div>
                        )}
                        {currentVolunteer && (
                          <div className="text-xs text-gray-500 truncate">
                            {t('current_booking_volunteer_label')}{' '}
                            {currentVolunteer.get('name')}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div>
                        <div>{formatDate(b.start)}</div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div>
                        <div>{formatDate(b.end)}</div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="text-center">
                        <div className="font-medium">{b.adults}</div>
                        {(b.children > 0 || b.infants > 0) && (
                          <div className="text-xs text-gray-500">
                            {b.children > 0 && `${b.children}c`}
                            {b.children > 0 && b.infants > 0 && '/'}
                            {b.infants > 0 && `${b.infants}i`}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="text-center">
                        {b.isHourly
                          ? '-'
                          : `${b.duration} ${t(
                              'current_booking_duration_nights',
                            )}`}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {getStatusBadge(b.status)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="text-right">
                        {b.totalAmount ? (
                          <div className="font-medium">
                            {priceFormat({
                              val: b.totalAmount?.val || 0,
                              cur: b.totalAmount?.cur || 'EUR',
                            })}
                          </div>
                        ) : (
                          <div className="text-gray-500">
                            {t('current_booking_free')}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    {bookingConfig?.pickUpEnabled && (
                      <TableCell className="whitespace-nowrap">
                        <div className="text-center">
                          {b.doesNeedPickup ? (
                            <span className="text-red-600">🚗</span>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </div>
                      </TableCell>
                    )}
                    <TableCell className="whitespace-nowrap">
                      <div className="text-center">
                        {b.doesNeedSeparateBeds ? (
                          <span className="text-blue-600">🛏️</span>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="flex flex gap-1 items-center">
                        <LinkButton
                          className="text-xs py-1 px-1 w-fit border-none enabled:bg-transparent bg-transparent"
                          variant="secondary"
                          size="small"
                          href={`/stay/${b._id}`}
                          target="_blank"
                        >
                          <ExternalLink size={16} />
                        </LinkButton>

                        {/* Check-in button for "being here" section */}
                        {title === t('current_bookings_people_here') &&
                          isPaidBooking &&
                          isSpaceHost &&
                          dayjs(b.end).isAfter(dayjs()) &&
                          dayjs(b.start).isSameOrBefore(dayjs(), 'day') &&
                          !isCheckedIn && (
                            <Button
                              className="text-xs py-1 px-1 w-fit border-none enabled:bg-transparent bg-transparent"
                              variant="secondary"
                              onClick={() => checkInBooking(b._id)}
                              isEnabled={!isLoading}
                              size="small"
                            >
                              ➡️ {t('booking_card_checkin')}{' '}
                              {isLoading && <Spinner />}
                            </Button>
                          )}

                        {/* Check-out button for "being here" section */}
                        {title === t('current_bookings_people_here') &&
                          isCheckedIn &&
                          !isCheckedOut &&
                          (isSpaceHost || isOwnBooking) && (
                            <Button
                              className="text-xs py-1 px-1 w-fit border-none enabled:bg-transparent bg-transparent"
                              variant="secondary"
                              onClick={() => checkOutBooking(b._id)}
                              isEnabled={!isLoading}
                              size="small"
                            >
                              ⬅️ {t('booking_card_checkout')}{' '}
                              {isLoading && <Spinner />}
                            </Button>
                          )}

                        {/* Check-in button for "will arrive" section */}
                        {title === t('current_bookings_will_arrive') &&
                          isPaidBooking &&
                          isSpaceHost &&
                          dayjs(b.end).isAfter(dayjs()) &&
                          dayjs(b.start).isSameOrBefore(dayjs(), 'day') &&
                          !isCheckedIn && (
                            <Button
                              className="text-xs py-1 px-1 w-fit border-none enabled:bg-transparent bg-transparent"
                              variant="secondary"
                              onClick={() => checkInBooking(b._id)}
                              isEnabled={!isLoading}
                              size="small"
                            >
                              ➡️ {t('booking_card_checkin')}{' '}
                              {isLoading && <Spinner />}
                            </Button>
                          )}

                        {/* Check-out button for "just left" section */}
                        {title === t('current_bookings_just_left') &&
                          isCheckedIn &&
                          !isCheckedOut &&
                          (isSpaceHost || isOwnBooking) && (
                            <Button
                              className="text-xs py-1 px-1 w-fit border-none enabled:bg-transparent bg-transparent"
                              variant="secondary"
                              onClick={() => checkOutBooking(b._id)}
                              isEnabled={!isLoading}
                              size="small"
                            >
                              ⬅️ {t('booking_card_checkout')}{' '}
                              {isLoading && <Spinner />}
                            </Button>
                          )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );

  if (error) {
    return <div className="validation-error">{JSON.stringify(error)}</div>;
  }

  const isLoading = loading || !bookings || !listings;

  return (
    <section className="min-h-[100vh]">
      <BookingsSearchBar
        value={searchTerm}
        onChange={setSearchTerm}
        isSearching={searchTerm.trim() !== debouncedSearchTerm}
        className="max-w-md mb-8"
      />

      {isLoading ? (
        <div className="my-16 flex items-center gap-1">
          <Spinner /> {t('generic_loading')}
        </div>
      ) : (
        <div className="space-y-8">
          {renderBookingsTable(
            isHere.slice(
              (isHerePage - 1) * BOOKINGS_PER_PAGE,
              isHerePage * BOOKINGS_PER_PAGE,
            ),
            t('current_bookings_people_here'),
            isHere.length,
          )}

          <div className="my-6">
            <Pagination
              loadPage={(page: number) => setIsHerePage(page)}
              page={isHerePage}
              limit={BOOKINGS_PER_PAGE}
              total={isHere.length}
            />
          </div>

          {renderBookingsTable(
            willArrive.slice(
              (willArrivePage - 1) * BOOKINGS_PER_PAGE,
              willArrivePage * BOOKINGS_PER_PAGE,
            ),
            t('current_bookings_will_arrive'),
            willArrive.length,
          )}

          <div className="my-6">
            <Pagination
              loadPage={(page: number) => setWillArrivePage(page)}
              page={willArrivePage}
              limit={BOOKINGS_PER_PAGE}
              total={willArrive.length}
            />
          </div>

          {renderBookingsTable(
            justLeft.slice(
              (justLeftPage - 1) * BOOKINGS_PER_PAGE,
              justLeftPage * BOOKINGS_PER_PAGE,
            ),
            t('current_bookings_just_left'),
            justLeft.length,
          )}

          <div className="my-6">
            <Pagination
              loadPage={(page: number) => setJustLeftPage(page)}
              page={justLeftPage}
              limit={BOOKINGS_PER_PAGE}
              total={justLeft.length}
            />
          </div>
        </div>
      )}
    </section>
  );
};

export default CurrentBooking;
