import Link from 'next/link';
import { useRouter } from 'next/router';

import { useState } from 'react';

import dayjs from 'dayjs';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';
import { Flag, MessageSquareMore } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useAuth } from '../../contexts/auth';
import { usePlatform } from '../../contexts/platform';
import { useConfig } from '../../hooks/useConfig';
import { BookingConfig } from '../../types/api';
import type { UnitListing } from '../../types/booking';
import type { HostNote, Stay } from '../../types/stay';
import { formatAssignedUnits } from '../../utils/assignedUnits.helpers';
import {
  dateToPropertyTimeZone,
  getBookingPaymentCheckoutPath,
  isStayCheckedIn,
  isStayCheckedOut,
} from '../../utils/booking.helpers';
import {
  canPayBooking,
  isBookingOwner,
} from '../../utils/bookingCoGuests.helpers';
import {
  computeCreditsOwed,
  computeFiatOwedMoney,
  computeTokensOwed,
  formatStayMoney,
} from '../../utils/stays.api';
import { hasFlaggedHealthAnswers } from '../../utils/volunteerApplication.helpers';
import BookingGuestNote from '../BookingGuestNote';
import BookingQuestionnaireAnswers from '../BookingQuestionnaireAnswers';
import BookingRequestButtons from '../BookingRequestButtons';
import BookingStatusTag from '../BookingStatusTag';
import UserInfoButton from '../UserInfoButton';
import BookingSurface from '../booking/bookingSurface';
import HostReasonModal from '../booking/hostActions/hostReasonModal';
import HostNoteBadge from '../booking/hostNoteBadge';
import { Button, LinkButton, Spinner } from '../ui';
import Heading from '../ui/Heading';

dayjs.extend(isSameOrBefore);

const sectionLabelClass =
  'text-[11px] font-semibold uppercase tracking-wide text-disabled';

const previewSecondaryCn =
  '!normal-case tracking-normal rounded-lg enabled:!border-line enabled:!bg-neutral-light !text-foreground !min-h-8 hover:!scale-100 !border-2 !py-2 !text-xs';

type CardPerson = { id: string; name?: string; photo?: string };
type CardGuest = CardPerson & { diet?: string };

interface Props {
  booking: any;
  listing: UnitListing;
  userInfo: any;
  guestInfo?: CardGuest[];
  payerInfo?: CardPerson;
  isLoadingUsers?: boolean;
  isCoGuestView?: boolean;
  eventName: string;
  volunteerName: string;
  link: string | null;
  isAdmin?: boolean;
  isHourly?: boolean;
  eventChatLink?: string;
  bookingConfig?: BookingConfig;
  bookingDetailHrefPrefix?: string;
  hostNote?: HostNote | null;
}

const BookingListPreview = ({
  booking: bookingMapItem,
  listing,
  userInfo,
  guestInfo,
  payerInfo,
  isLoadingUsers = false,
  isCoGuestView = false,
  eventName,
  volunteerName,
  link,
  isAdmin: _isAdmin,
  isHourly,
  eventChatLink,
  bookingConfig,
  // /bookings/<id> is only a next.config redirect; followed client-side it drops the id.
  bookingDetailHrefPrefix = '/stay',
  hostNote,
}: Props) => {
  const t = useTranslations();

  const { TIME_ZONE } = useConfig();

  const chatLink = eventChatLink || bookingConfig?.chatLink || '';

  const raw = bookingMapItem.toJS();
  const {
    _id,
    start,
    end,
    status,
    created,
    createdBy,
    adults,
    doesNeedPickup,
    adminBookingReason,
    roomOrBedNumbers,
    paidBy,
    guests,
    isFriendsBooking,
    useTokens,
    paymentDelta,
    pendingModification,
    fields,
    message,
    checkedIn,
    checkedOut,
  } = raw;

  const router = useRouter();

  const { platform }: any = usePlatform();
  const { user } = useAuth();

  const [isLoading, setIsLoading] = useState(false);

  const isPaidBooking =
    status === 'paid' ||
    status === 'credits-paid' ||
    status === 'tokens-staked';

  const isCheckedIn = isStayCheckedIn(raw);
  const isCheckedOut = isStayCheckedOut(raw);

  const isSpaceHost = user?.roles.includes('space-host');
  const isAdmin = Boolean(user?.roles.includes('admin'));
  const canManageBooking = Boolean(isSpaceHost || isAdmin);
  const people = { createdBy, paidBy, guests, isFriendsBooking };
  const isOwnBooking = isBookingOwner(people, user?._id);
  const canPay = canPayBooking(people, user?._id);

  const fiatOwedMoney = computeFiatOwedMoney(raw as Stay);
  const oweds = {
    fiatOwed: fiatOwedMoney.val,
    tokensOwed: computeTokensOwed(raw as Stay),
    creditsOwed: computeCreditsOwed(raw as Stay),
  };

  const flagPickup =
    bookingConfig?.pickUpEnabled &&
    doesNeedPickup &&
    start > new Date(Date.now() - 12 * 60 * 60 * 1000);

  // "Read this one carefully" signal for hosts, not an automatic rejection.
  const flagHealthDisclosure = hasFlaggedHealthAnswers(raw?.volunteerInfo);
  const startFormatted = dayjs(start).format('DD/MM/YYYY');
  const presenceTime = (date: string) =>
    (TIME_ZONE ? dayjs(date).tz(TIME_ZONE) : dayjs(date)).format('HH:mm');

  const endFormatted = dayjs(end).format('DD/MM/YYYY');
  const createdFormatted = dayjs(created).format('DD/MM/YYYY - HH:mm:A');

  const [hostDecision, setHostDecision] = useState<'approve' | 'reject' | null>(
    null,
  );
  const decideAsHost = async (reason: string) => {
    if (hostDecision === 'approve') {
      await platform.bookings.confirm(_id, reason);
    } else {
      await platform.bookings.reject(_id, reason);
    }
  };

  const checkInBooking = async () => {
    try {
      setIsLoading(true);
      await platform.bookings.checkIn(_id);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };
  const checkOutBooking = async () => {
    try {
      setIsLoading(true);
      await platform.bookings.checkOut(_id);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const assignedUnits = formatAssignedUnits(listing, roomOrBedNumbers, t);

  const detailParts = [eventName, volunteerName].filter(Boolean);
  const detailLine = detailParts.join(' · ');
  const eventVolunteerHref = link && detailParts.length > 0 ? link : undefined;

  const bookingDetailHref = `${bookingDetailHrefPrefix.replace(/\/$/, '')}/${_id}`;

  const renderPerson = (person: CardPerson, diet?: string) => (
    <div key={person.id}>
      <UserInfoButton
        variant="preview"
        userInfo={{ name: person.name, photo: person.photo }}
        createdBy={person.id}
        isLoading={isLoadingUsers}
        fallbackName={t('booking_unknown_guest')}
      />
      {canManageBooking && diet && (
        <p className="pl-10 text-xs text-disabled">
          {t('user_data_diet')} {String(diet)}
        </p>
      )}
    </div>
  );

  return (
    <BookingSurface
      tone="elevated"
      padding="md"
      className="flex w-full flex-col gap-3 focus-within:outline-none"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Heading
          level={4}
          className="!mt-0 max-w-[min(100%,20rem)] flex-1 font-semibold tracking-normal normal-case"
        >
          <Link
            href={bookingDetailHref}
            className="text-foreground outline-none hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 rounded-sm"
          >
            {listing.name}
          </Link>
        </Heading>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          {flagPickup && (
            <span className="inline-flex items-center rounded-full bg-failure px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">
              {t('booking_card_pickup_needed')}
            </span>
          )}
          <BookingStatusTag status={status} />
          {(checkedOut || checkedIn) && (
            <span className="inline-flex items-center rounded-full bg-neutral px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-foreground">
              {checkedOut
                ? t('booking_card_checked_out_at', {
                    time: presenceTime(checkedOut),
                  })
                : t('booking_card_checked_in_at', {
                    time: presenceTime(checkedIn),
                  })}
            </span>
          )}
          {canManageBooking && flagHealthDisclosure && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-accent-light px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-accent"
              title={t('volunteer_application_health_flag_hint')}
            >
              <Flag className="h-3 w-3" aria-hidden="true" />
              {t('volunteer_application_health_flag')}
            </span>
          )}
          {isFriendsBooking && (
            <span className="inline-flex items-center rounded-full bg-accent px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">
              {t('friends_booking_title')}
            </span>
          )}
          {isCoGuestView && (
            <span className="inline-flex items-center rounded-full bg-neutral px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-foreground">
              {t('booking_co_guest_badge')}
            </span>
          )}
        </div>
      </div>

      {!router.pathname.includes('requests') &&
        detailLine &&
        (eventVolunteerHref ? (
          <Link
            href={eventVolunteerHref}
            className="text-sm text-muted-foreground outline-none hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 rounded-sm"
          >
            {detailLine}
          </Link>
        ) : (
          <p className="text-sm text-muted-foreground">{detailLine}</p>
        ))}

      {assignedUnits ? (
        <p className="text-xs text-disabled">
          {assignedUnits} {t('booking_assigned_unit_may_change')}
        </p>
      ) : null}

      <div className="flex flex-col gap-0.5 text-xs text-disabled">
        <p>{createdFormatted}</p>
        <p className="break-all">
          <Link
            className="font-medium text-foreground outline-none hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 rounded-sm"
            href={bookingDetailHref}
          >
            # {_id}
          </Link>
        </p>
      </div>

      {adminBookingReason && (
        <BookingSurface
          tone="banner"
          padding="sm"
          className="text-center text-xs font-semibold"
        >
          {adminBookingReason}
        </BookingSurface>
      )}

      {status === 'confirmed' && oweds.fiatOwed > 0.005 && (
        <p className="text-sm font-medium">
          {t('booking_fiat_still_owed', {
            amount: formatStayMoney(fiatOwedMoney),
          })}
        </p>
      )}

      {pendingModification?.requiresHostApproval && (
        <BookingSurface tone="banner" padding="sm" className="text-xs">
          {t('booking_details_modification_pending')}
        </BookingSurface>
      )}

      {!isFriendsBooking &&
        renderPerson({ ...userInfo, id: createdBy }, userInfo?.diet)}

      {guestInfo && guestInfo.map((guest) => renderPerson(guest, guest.diet))}

      {isFriendsBooking && (
        <div>
          <p className={sectionLabelClass}>{t('booking_card_booked_by')}</p>
          {renderPerson({ ...userInfo, id: createdBy })}
        </div>
      )}

      {payerInfo && (
        <div>
          <p className={sectionLabelClass}>{t('booking_card_paid_by')}</p>
          {renderPerson(payerInfo)}
        </div>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <div>
          <p className={sectionLabelClass}>{t('booking_card_checkin')}</p>
          <p>
            {isHourly
              ? dateToPropertyTimeZone(TIME_ZONE, start)
              : startFormatted}
          </p>
        </div>
        <div>
          <p className={sectionLabelClass}>{t('booking_card_checkout')}</p>
          <p>
            {isHourly ? dateToPropertyTimeZone(TIME_ZONE, end) : endFormatted}
          </p>
        </div>
      </div>
      <div className="flex gap-4 text-sm">
        <p>
          <span className={sectionLabelClass}>{t('booking_card_guests')} </span>
          <span>{adults}</span>
        </p>
      </div>

      {canManageBooking && (
        <BookingQuestionnaireAnswers compact fields={fields} />
      )}

      {canManageBooking && <BookingGuestNote compact message={message} />}

      {canManageBooking && <HostNoteBadge note={hostNote} />}

      {chatLink ? (
        <LinkButton
          size="small"
          className={previewSecondaryCn}
          href={chatLink}
          variant="secondary"
          isFullWidth={false}
        >
          <span className="flex items-center gap-2">
            <MessageSquareMore className="h-4 w-4 shrink-0" />
            <span className="normal-case tracking-normal">
              {eventName
                ? t('booking_card_open_event_chat')
                : t('booking_card_open_chat')}
            </span>
          </span>
        </LinkButton>
      ) : null}

      <div className="flex flex-col gap-2 pt-1">
        <Link href={bookingDetailHref} passHref>
          <Button
            variant="secondary"
            size="small"
            className={previewSecondaryCn}
          >
            {t('ticket_list_view_booking')}
          </Button>
        </Link>

        {userInfo?.email && !isOwnBooking && canManageBooking && (
          <LinkButton
            variant="secondary"
            size="small"
            className={previewSecondaryCn}
            href={`mailto:${userInfo.email}`}
          >
            {t('booking_card_email_user')}
          </LinkButton>
        )}

        {canPay && (status === 'confirmed' || status === 'pending-payment') && (
          <Link
            href={getBookingPaymentCheckoutPath({
              bookingId: _id,
              status,
              paymentDelta,
              useTokens: Boolean(useTokens),
              fiatOwed: oweds.fiatOwed,
              tokensOwed: oweds.tokensOwed,
              creditsOwed: oweds.creditsOwed,
            })}
            passHref
          >
            <Button
              variant="primary"
              size="small"
              className="!normal-case tracking-normal rounded-lg hover:!scale-100 !text-xs !min-h-8"
            >
              {t('checkout_complete_payment')}
            </Button>
          </Link>
        )}

        {isPaidBooking &&
          isSpaceHost &&
          dayjs(bookingMapItem.get('end')).isAfter(dayjs()) &&
          dayjs(bookingMapItem.get('start')).isSameOrBefore(dayjs(), 'day') &&
          !isCheckedIn && (
            <Button
              variant="secondary"
              size="small"
              className={previewSecondaryCn}
              onClick={checkInBooking}
              isEnabled={!isLoading}
            >
              {t('booking_card_checkin')} {isLoading && <Spinner />}
            </Button>
          )}
        {isCheckedIn && !isCheckedOut && (isSpaceHost || isOwnBooking) && (
          <Button
            variant="secondary"
            size="small"
            className={previewSecondaryCn}
            onClick={checkOutBooking}
            isEnabled={!isLoading}
          >
            {t('booking_card_checkout')} {isLoading && <Spinner />}
          </Button>
        )}

        {(!isCoGuestView || canManageBooking) && (
          <BookingRequestButtons
            listPreview
            hideCheckoutButton
            hideCancelButton
            paymentDelta={paymentDelta}
            useTokens={Boolean(useTokens)}
            _id={_id}
            status={status}
            createdBy={createdBy}
            paidBy={paidBy}
            guests={guests}
            isFriendsBooking={isFriendsBooking}
            end={end}
            start={start}
            confirmBooking={() => setHostDecision('approve')}
            rejectBooking={() => setHostDecision('reject')}
          />
        )}
        {hostDecision && (
          <HostReasonModal
            title={t(
              hostDecision === 'approve'
                ? 'booking_confirm_button'
                : 'booking_reject_button',
            )}
            onSubmit={decideAsHost}
            onClose={() => setHostDecision(null)}
          />
        )}
      </div>
    </BookingSurface>
  );
};

export default BookingListPreview;
