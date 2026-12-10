import { useCallback, useEffect, useMemo, useRef } from 'react';

import dayjs from 'dayjs';
import { fromJS } from 'immutable';
import { useTranslations } from 'next-intl';

import { BOOKINGS_PER_PAGE, MAX_LISTINGS_TO_FETCH } from '../constants';
import { useAuth } from '../contexts/auth';
import { usePlatform } from '../contexts/platform';
import { useHostNotes } from '../hooks/useHostNotes';
import { Listing } from '../types';
import { BookingConfig } from '../types/api';
import type { UnitListing } from '../types/booking';
import {
  getBookingAnswers,
  getBookingListingDisplayName,
  getBookingListingEmbedded,
  getBookingListingRefId,
} from '../utils/booking.helpers';
import {
  bookingUserIds,
  getBookingCoGuestIds,
  getBookingPayerToShow,
  isBookingCoGuest,
} from '../utils/bookingCoGuests.helpers';
import {
  BookingListQuery,
  bookingListFilter,
  fetchAllBookings,
  findBookingListTotal,
  loadBookingList,
} from '../utils/bookings';
import { storeVolunteersByIds } from '../utils/community';
import { csvCell } from '../utils/csv';
import { storeEventsByIds } from '../utils/events';
import {
  ListingFilter,
  storeListingsByIds,
  useListings,
} from '../utils/listings';
import { loadUsersByIds, usersByIdsFilter } from '../utils/users';
import BookingActionsDropdown from './BookingActionsDropdown';
import BookingListPreview from './BookingListPreview/BookingListPreview';
import Pagination from './Pagination';
import { Button, Heading, Spinner } from './ui';

interface Props {
  query: BookingListQuery;
  page: number;
  setPage: (page: number) => void;
  bookingConfig?: BookingConfig;
  hideExportCsv?: boolean;
  previewAsAdmin?: boolean;
  bookingDetailHrefPrefix?: string;
  // Offered in the empty state when filters may be hiding results.
  onSearchAll?: () => void;
}

type CardUser = {
  _id: string;
  screenname?: string;
  photo?: string;
  email?: string;
  preferences?: { diet?: string };
};

const allListingsFilter: ListingFilter = {
  where: {},
  limit: MAX_LISTINGS_TO_FETCH,
};

const Bookings = ({
  query,
  page,
  setPage,
  bookingConfig,
  hideExportCsv = false,
  previewAsAdmin = true,
  bookingDetailHrefPrefix,
  onSearchAll,
}: Props) => {
  const t = useTranslations();
  const { platform }: any = usePlatform();
  const { user } = useAuth();
  const currentUserId = user?._id;

  const isSpaceHost = user?.roles?.includes('space-host');
  const canManageBookings = Boolean(
    isSpaceHost || user?.roles?.includes('admin'),
  );

  const queryKey = JSON.stringify(query);
  const loaded = platform.booking.find(bookingListFilter(query));
  const loadFailed =
    !loaded && platform.booking.areLoading(bookingListFilter(query)) === false;
  const isLoadingBookings = !loaded && !loadFailed;
  const loadedTotal = findBookingListTotal(platform, query);

  // The last list shown stays up, dimmed, while the next query loads.
  const shown = useRef<{ bookings: any; total?: number }>({
    bookings: undefined,
  });
  if (loaded) shown.current = { bookings: loaded, total: loadedTotal };
  const bookings = loaded ?? (loadFailed ? undefined : shown.current.bookings);
  const total = loaded ? loadedTotal : shown.current.total;

  useEffect(() => {
    loadBookingList(platform, query);
  }, [queryKey]);

  const bookingIds: string[] = useMemo(
    () => (bookings ? bookings.map((b: any) => b.get('_id')).toJS() : []),
    [bookings],
  );
  const { hostNotes } = useHostNotes(
    canManageBookings && bookingIds.length > 0 ? bookingIds : undefined,
  );
  const listingsData = useListings(platform, allListingsFilter);

  const listingOptions = useMemo(() => {
    if (!listingsData) return [];
    return listingsData.toJS().map((listing: Listing) => ({
      value: listing._id,
      label: listing.name,
    }));
  }, [listingsData]);

  const userIds: string[] = useMemo(
    () =>
      bookings
        ? bookingUserIds(
            bookings
              .map((b: any) => ({
                createdBy: b.get('createdBy'),
                paidBy: b.get('paidBy'),
                guests: b.get('guests'),
              }))
              .toJS(),
          )
        : [],
    [bookings],
  );
  const pageUsers = platform.user.find(usersByIdsFilter(userIds));
  const isLoadingUsers =
    userIds.length > 0 &&
    !pageUsers &&
    platform.user.areLoading(usersByIdsFilter(userIds)) !== false;
  const usersById: Map<string, CardUser> = useMemo(
    () =>
      new Map(
        (pageUsers?.toJS() ?? []).map((user: CardUser) => [user._id, user]),
      ),
    [pageUsers],
  );

  useEffect(() => {
    if (!bookings) return;
    const eventIds = bookings
      .map((b: any) => b.get('eventId'))
      .filter(Boolean)
      .toJS();
    const volunteerIds = bookings
      .map((b: any) => b.get('volunteerId'))
      .filter(Boolean)
      .toJS();
    const listingIds = bookings
      .map((b: any) => getBookingListingRefId(b.get('listing')))
      .filter((id: string | null) => id != null && id !== '')
      .toJS();
    if (eventIds.length > 0) storeEventsByIds(platform, eventIds);
    if (volunteerIds.length > 0) storeVolunteersByIds(platform, volunteerIds);
    if (listingIds.length > 0) storeListingsByIds(platform, listingIds);
    if (userIds.length > 0) loadUsersByIds(platform, userIds);
  }, [bookings]);

  const handleExportCsv = useCallback(async () => {
    if (!loaded) return;
    const allBookings = fromJS(await fetchAllBookings(query)) as any;
    const exportUserIds = bookingUserIds(allBookings.toJS());
    // The store's state only updates on the next render, so names come from the load's result.
    const loadedUsers = exportUserIds.length
      ? (await loadUsersByIds(platform, exportUserIds))?.results?.toJS?.()
      : [];
    const exportUsers = new Map<string, CardUser>(
      (loadedUsers ?? []).map((user: CardUser) => [user._id, user]),
    );

    const headers = [
      { label: 'ID', key: 'id' },
      { label: 'Name', key: 'name' },
      { label: 'Listing', key: 'listing' },
      { label: 'Event', key: 'event' },
      { label: 'Guests', key: 'guests' },
      { label: 'Volunteer', key: 'volunteer' },
      { label: 'Arrival', key: 'arrival' },
      ...(bookingConfig?.pickUpEnabled
        ? [{ label: 'Pickup', key: 'pickup' }]
        : []),
      { label: 'Total', key: 'total' },
      { label: 'Questionnaire', key: 'questionnaire' },
    ];
    const data = allBookings
      .map((booking: any) => {
        const user =
          exportUsers.get(booking.get('createdBy')) ??
          usersById.get(booking.get('createdBy'));
        const listingRef = booking.get('listing');
        const listingId = getBookingListingRefId(listingRef);
        const listing = listingId ? platform.listing.findOne(listingId) : null;
        const bookingEvent = platform.event.findOne(booking.get('eventId'));

        return {
          id: booking.get('_id'),
          name: user?.screenname,
          listing:
            listing?.get('name') ??
            getBookingListingDisplayName(listingRef, listing, ''),
          event: bookingEvent?.get('name'),
          guests: booking.get('adults'),
          volunteer: booking.get('volunteerId'),
          arrival: booking.get('start'),
          ...(bookingConfig?.pickUpEnabled
            ? { pickup: booking.get('doesNeedPickup') }
            : {}),
          total:
            booking.getIn(['total', 'val']) ??
            booking.getIn(['priceLock', 'total', 'val']) ??
            booking.getIn(['fiatTarget', 'val']),
          questionnaire: getBookingAnswers(
            booking.get('fields')?.toJS?.() ?? booking.get('fields'),
          )
            .map(({ question, answer }) => `${question}: ${answer}`)
            .join(' | '),
        };
      })
      .toJS();

    const csvContent = [
      headers.map((h) => csvCell(h.label)).join(','),
      ...data.map((row: Record<string, string | number>) =>
        headers.map((h) => csvCell(row[h.key])).join(','),
      ),
    ].join('\n');

    const blob = new Blob([csvContent], {
      type: 'text/csv;charset=utf-8;',
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `bookings-${dayjs().format('YYYY-MM-DD.HH:mm')}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }, [loaded, query, usersById, platform, bookingConfig]);

  const isEmpty = !bookings || bookings.count() === 0;

  return (
    <div>
      <section>
        {loadFailed ? (
          <p className="validation-error my-16">
            {t('bookings_list_load_error')}
          </p>
        ) : !bookings ? (
          <div className="my-16 flex items-center gap-2">
            <Spinner /> {t('generic_loading')}
          </div>
        ) : (
          <div className="columns">
            <div className="flex flex-start items-center gap-2 border-b pb-4">
              <Heading level={2} className="mr-2 whitespace-nowrap">
                {total ?? 0}{' '}
                {total === 1
                  ? t('booking_requests_result')
                  : t('booking_requests_results')}
              </Heading>
              {isLoadingBookings && <Spinner />}

              {(!hideExportCsv || isSpaceHost) && (
                <div className="ml-auto">
                  <BookingActionsDropdown
                    listingOptions={listingOptions}
                    onExportCsv={handleExportCsv}
                    showExportCsv={!hideExportCsv}
                    showCreateBooking={isSpaceHost}
                  />
                </div>
              )}
            </div>
            <div
              aria-busy={isLoadingBookings}
              className={`bookings-list mt-8 grid grid-cols-1 justify-items-start gap-4 transition-opacity md:grid-cols-2 ${
                isLoadingBookings ? 'opacity-50' : ''
              }`}
            >
              {isEmpty ? (
                onSearchAll && !isLoadingBookings ? (
                  <div className="mt-4 flex flex-col items-start gap-2">
                    <p>{t('bookings_no_results_with_filters')}</p>
                    <Button
                      variant="secondary"
                      size="small"
                      onClick={onSearchAll}
                    >
                      {t('bookings_search_all')}
                    </Button>
                  </div>
                ) : (
                  <p className="mt-4">{t('no_bookings')}</p>
                )
              ) : (
                bookings.map((booking: any) => {
                  const listingRef = booking.get('listing');
                  const listingId = getBookingListingRefId(listingRef);
                  const listing = listingId
                    ? platform.listing.findOne(listingId)
                    : null;
                  const embedded = getBookingListingEmbedded(listingRef);
                  const listingName = getBookingListingDisplayName(
                    listingRef,
                    listing,
                    t('no_listing_type'),
                  );

                  const people = {
                    createdBy: booking.get('createdBy'),
                    paidBy: booking.get('paidBy'),
                    guests: booking.get('guests'),
                    isFriendsBooking: booking.get('isFriendsBooking'),
                  };
                  const booker = usersById.get(people.createdBy);
                  const payerId = getBookingPayerToShow(people);
                  const payer = payerId ? usersById.get(payerId) : undefined;

                  const currentEvent = platform.event.findOne(
                    booking.get('eventId'),
                  );

                  const currentVolunteer = platform.volunteer.findOne(
                    booking.get('volunteerId'),
                  );
                  let link;
                  if (currentEvent) {
                    link =
                      currentEvent && `/events/${currentEvent.get('slug')}`;
                  }
                  if (currentVolunteer) {
                    link =
                      currentVolunteer &&
                      `/volunteer/${currentVolunteer.get('slug')}`;
                  }

                  const guests = getBookingCoGuestIds(people).map((id) => {
                    const guest = usersById.get(id);
                    return {
                      id,
                      name: guest?.screenname,
                      photo: guest?.photo,
                      diet: guest?.preferences?.diet,
                    };
                  });

                  const isCoGuestView = isBookingCoGuest(people, currentUserId);

                  const unitListing: UnitListing = {
                    name: listingName,
                    private: Boolean(
                      (listing && listing.get('private')) ?? embedded.private,
                    ),
                    // 0 when unknown: numbers the unit instead of hiding it behind the bare name.
                    quantity:
                      (listing && listing.get('quantity')) ??
                      embedded.quantity ??
                      0,
                  };
                  const isHourlyListing =
                    (listing && listing.get('priceDuration') === 'hour') ||
                    embedded.priceDuration === 'hour';

                  return (
                    <BookingListPreview
                      isAdmin={previewAsAdmin}
                      key={booking.get('_id')}
                      booking={platform.booking.findOne(booking.get('_id'))}
                      listing={unitListing}
                      isHourly={isHourlyListing}
                      userInfo={
                        booker && {
                          name: booker.screenname,
                          photo: booker.photo,
                          diet: booker.preferences?.diet,
                          email: booker.email,
                        }
                      }
                      guestInfo={guests}
                      payerInfo={
                        payerId
                          ? {
                              id: payerId,
                              name: payer?.screenname,
                              photo: payer?.photo,
                            }
                          : undefined
                      }
                      isLoadingUsers={isLoadingUsers}
                      isCoGuestView={isCoGuestView}
                      eventName={currentEvent && currentEvent.get('name')}
                      eventChatLink={
                        currentEvent && currentEvent.get('chatLink')
                      }
                      volunteerName={
                        currentVolunteer && currentVolunteer.get('name')
                      }
                      link={link}
                      bookingConfig={bookingConfig}
                      bookingDetailHrefPrefix={bookingDetailHrefPrefix}
                      hostNote={hostNotes[booking.get('_id')]}
                    />
                  );
                })
              )}
            </div>
          </div>
        )}
      </section>

      <div className="my-10">
        <Pagination
          loadPage={(page: number) => {
            setPage(page);
          }}
          page={page}
          limit={BOOKINGS_PER_PAGE}
          total={total}
        />
      </div>
    </div>
  );
};

export default Bookings;
