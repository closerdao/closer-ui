import { useEffect, useState } from 'react';

import { List, fromJS } from 'immutable';

import type { Listing } from '../types';
import { throwApiError, trpc, trpcFor } from './trpc';

type Platform = Record<string, any>;

// The platform store filters the listings pages send; tRPC filters on `availableFor` only.
export type ListingFilter = {
  where: { availableFor?: { $in: string[] } };
  limit: number;
  sort_by?: string;
};

// `token` is a server render's cookie token, which the browser's own client cannot see.
type ListingReadOptions = { cache: false } | { token: string | undefined };

// In the API's default order; `{}` stands for a listing the caller cannot read.
export const fetchListings = async (params?: {
  limit: number;
}): Promise<Listing[]> => {
  const results = await trpc.listing.list.query(params).catch(throwApiError);
  return results as Listing[];
};

// A 404 rejection if missing; a channel-only grant is NOT_FOUND too.
export const fetchListing = async (
  idOrSlug: string,
  options?: ListingReadOptions,
): Promise<Listing> => {
  const token = options && 'token' in options ? options.token : undefined;
  const result = await (token ? trpcFor(token) : trpc).listing.get
    .query({ idOrSlug })
    .catch(throwApiError);
  return result as Listing;
};

const toListInput = ({ where, limit, sort_by }: ListingFilter) => ({
  limit,
  sortBy: sort_by ?? '-created',
  ...(where.availableFor ? { availableFor: where.availableFor.$in } : {}),
});

// The listings for `filter` in local state, as an Immutable List.
export const useListings = (
  platform: Platform | undefined,
  filter: ListingFilter,
): List<any> | undefined => {
  const [trpcRead, setTrpcRead] = useState<{ key: string; list: List<any> }>();
  const filterKey = JSON.stringify(filter);

  useEffect(() => {
    let cancelled = false;
    // A failed read is an empty list, never the previous filter's: a page waiting on it would spin forever.
    trpc.listing.list
      .query(toListInput(filter))
      .then((results) => fromJS(results) as List<any>)
      .catch(() => List())
      .then((list) => {
        if (!cancelled) setTrpcRead({ key: filterKey, list });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filterKey stands for filter
  }, [platform, filterKey]);

  return trpcRead?.key === filterKey ? trpcRead.list : undefined;
};

type ListingLoadFilter = {
  where: {
    availableFor?: { $in: (string | null)[] };
    _id?: { $in: (string | null)[] };
  };
  limit?: number;
  sort_by?: string;
};

// The store's `get(filter)`, where `find(filter)` reads it; an `_id` filter reads each listing, as listing.list has no id filter.
export const loadListings = (platform: Platform, filter: ListingLoadFilter) => {
  const ids = filter.where._id?.$in;
  return platform.listing.get(filter, {
    load: () =>
      ids
        ? Promise.all(
            [...new Set(ids)].map((id) =>
              trpc.listing.get.query({ idOrSlug: `${id}` }).catch(() => null),
            ),
          ).then((listings) =>
            listings.filter((listing) => listing && '_id' in listing),
          )
        : trpc.listing.list
            .query(toListInput(filter as ListingFilter))
            .catch(throwApiError),
  });
};

// Puts the listings with `ids` in the store, where the bookings tables read them with `findOne`.
export const storeListingsByIds = async (
  platform: Platform,
  ids: string[],
): Promise<void> => {
  // listing.list has no id filter; the batch link sends these reads as one request.
  const listings = await Promise.all(
    [...new Set(ids)].map((idOrSlug) =>
      trpc.listing.get.query({ idOrSlug }).catch(() => null),
    ),
  );
  listings.forEach((listing) => {
    if (listing && '_id' in listing) platform.listing.set(listing);
  });
};

// Puts one listing in the store, as the store's `getOne(id)` did; a failed read leaves it out.
export const storeListing = async (
  platform: Platform,
  id: string,
): Promise<void> => {
  const listing = await trpc.listing.get
    .query({ idOrSlug: id })
    .catch(() => null);
  if (listing && '_id' in listing) platform.listing.set(listing);
};

// EditModel load/save/remove over tRPC.
export const listingEditModelBackend = () => ({
  load: (id: string) =>
    trpc.listing.get.query({ idOrSlug: id }).catch(throwApiError),
  save: (payload: any, id?: string) =>
    (id
      ? trpc.listing.update.mutate({ idOrSlug: id, data: payload })
      : trpc.listing.create.mutate(payload)
    ).catch(throwApiError),
  remove: async (id: string) => {
    await trpc.listing.remove.mutate({ id }).catch(throwApiError);
  },
});
