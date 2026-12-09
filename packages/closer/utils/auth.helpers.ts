import dayjs from 'dayjs';

export const userNeedsWalletLinked = (
  user: { _id?: string; walletAddress?: string } | null | undefined,
): boolean => Boolean(user?._id && !user.walletAddress);

export const userHasLinkedWallet = (
  user: { walletAddress?: string } | null | undefined,
): boolean => Boolean(user?.walletAddress);

// Only same-site paths: no scheme, no `//host` or `/\host`, no control characters browsers strip.
const onSitePath = (value: string | string[] | undefined) =>
  typeof value === 'string' &&
  /^\/(?![/\\])/.test(value) &&
  !/[\u0000-\u001f]/.test(value)
    ? value
    : undefined;

const withQuery = (path: string, query: string) =>
  `${path}${path.includes('?') ? '&' : '?'}${query}`;

export const getRedirectUrl = ({
  back,
  source,
  start,
  end,
  adults,
  useTokens,
  eventId,
  volunteerId,
  hasSubscription,
}: {
  back: string | string[] | undefined;
  source: string | string[] | undefined;
  start: string | string[] | undefined;
  end: string | string[] | undefined;
  adults: string | string[] | undefined;
  useTokens: string | string[] | undefined;
  eventId: string | string[] | undefined;
  volunteerId: string | string[] | undefined;
  hasSubscription: boolean;
}) => {
  const dateFormat = 'YYYY-MM-DD';
  const safeBack = onSitePath(back);
  const safeSource = onSitePath(source);
  if (!safeSource) {
    if (!safeBack) return '/';
    if (!start || !end || !adults) return safeBack;
    return withQuery(
      safeBack,
      `start=${dayjs(start as string).format(dateFormat)}&end=${dayjs(
        end as string,
      ).format(dateFormat)}&adults=${adults}&useTokens=${useTokens}${
        volunteerId ? `&volunteerId=${volunteerId}` : ''
      }${eventId ? `&eventId=${eventId}` : ''}`,
    );
  }
  if (hasSubscription) return safeSource;
  return safeBack
    ? withQuery(safeBack, `source=${encodeURIComponent(safeSource)}`)
    : '/';
};

export const getSignupRedirectUrl = (
  back: string | string[] | undefined,
  source: string | string[] | undefined,
) => {
  const safeBack = onSitePath(back);
  const safeSource = onSitePath(source);
  if (!safeBack) return '/settings';
  return safeSource
    ? withQuery(safeBack, `source=${encodeURIComponent(safeSource)}`)
    : safeBack;
};
