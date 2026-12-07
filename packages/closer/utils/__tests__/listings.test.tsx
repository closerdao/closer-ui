import { renderHook, waitFor } from '@testing-library/react';
import { TRPCClientError } from '@trpc/client';
import { fromJS } from 'immutable';

import {
  ListingFilter,
  fetchListing,
  fetchListings,
  listingEditModelBackend,
  loadListings,
  storeListing,
  storeListingsByIds,
  useListings,
} from '../listings';
import { trpc, trpcFor } from '../trpc';

const mockServerGet = jest.fn();

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpcFor: jest.fn(() => ({ listing: { get: { query: mockServerGet } } })),
  trpc: {
    listing: {
      list: { query: jest.fn() },
      get: { query: jest.fn() },
      create: { mutate: jest.fn() },
      update: { mutate: jest.fn() },
      remove: { mutate: jest.fn() },
    },
  },
}));

const mockedTrpcFor = trpcFor as jest.Mock;
const listing = trpc.listing as unknown as {
  list: { query: jest.Mock };
  get: { query: jest.Mock };
  create: { mutate: jest.Mock };
  update: { mutate: jest.Mock };
  remove: { mutate: jest.Mock };
};

const dorm = { _id: 'l1', slug: 'dorm', name: 'Dorm' };
const cabin = { _id: 'l2', slug: 'cabin', name: 'Cabin' };

const adminFilter: ListingFilter = { where: {}, limit: 100 };
const previewFilter: ListingFilter = {
  where: { availableFor: { $in: ['guests', 'team'] } },
  limit: 6,
};
const liosFilter: ListingFilter = {
  where: { availableFor: { $in: ['guests'] } },
  sort_by: 'created',
  limit: 6,
};

const makePlatform = () => ({
  listing: {
    find: jest.fn(),
    get: jest.fn().mockResolvedValue(undefined),
    getOne: jest.fn().mockResolvedValue(undefined),
    set: jest.fn(),
  },
});

const notFound = () =>
  new TRPCClientError('Listing not found', {
    result: {
      error: {
        message: 'Listing not found',
        code: -32004,
        data: { code: 'NOT_FOUND', httpStatus: 404, zodError: null },
      },
    },
  });

beforeEach(() => {
  jest.clearAllMocks();
});

describe('on tRPC', () => {
  it('lists with only the caller limit, in the default order', async () => {
    listing.list.query.mockResolvedValue([dorm, {}]);

    await expect(fetchListings({ limit: 30 })).resolves.toEqual([dorm, {}]);
    await fetchListings();

    expect(listing.list.query.mock.calls).toEqual([
      [{ limit: 30 }],
      [undefined],
    ]);
  });

  it('reads one by id or slug on the browser client', async () => {
    listing.get.query.mockResolvedValue(dorm);

    await expect(fetchListing('dorm')).resolves.toBe(dorm);
    await fetchListing('dorm', { cache: false });
    await fetchListing('dorm', { token: undefined });

    expect(listing.get.query).toHaveBeenCalledTimes(3);
    expect(listing.get.query).toHaveBeenCalledWith({ idOrSlug: 'dorm' });
    expect(mockedTrpcFor).not.toHaveBeenCalled();
  });

  it('reads with a server render token on a client of its own', async () => {
    mockServerGet.mockResolvedValue(dorm);

    await expect(fetchListing('l1', { token: 'ssr-jwt' })).resolves.toBe(dorm);

    expect(mockedTrpcFor).toHaveBeenCalledWith('ssr-jwt');
    expect(mockServerGet).toHaveBeenCalledWith({ idOrSlug: 'l1' });
    expect(listing.get.query).not.toHaveBeenCalled();
  });

  it('rejects a server read the way it rejects a browser one', async () => {
    mockServerGet.mockRejectedValue(notFound());

    await expect(
      fetchListing('gone', { token: 'ssr-jwt' }),
    ).rejects.toMatchObject({ response: { status: 404 } });
  });

  it('rejects a missing listing with the 404 axios gave', async () => {
    listing.get.query.mockRejectedValue(notFound());

    await expect(fetchListing('gone')).rejects.toMatchObject({
      message: 'Listing not found',
      response: { status: 404, data: { error: 'Listing not found' } },
    });
  });

  it('holds the store query in local state as an Immutable list', async () => {
    const platform = makePlatform();
    listing.list.query.mockResolvedValue([dorm, cabin]);

    const { result } = renderHook(() => useListings(platform, adminFilter));

    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current?.count()).toBe(2));
    expect(result.current?.getIn([1, 'name'])).toBe('Cabin');
    expect(listing.list.query).toHaveBeenCalledWith({
      limit: 100,
      sortBy: '-created',
    });
    expect(platform.listing.get).not.toHaveBeenCalled();
    expect(platform.listing.find).not.toHaveBeenCalled();
  });

  it('sends availableFor and a caller sort_by', async () => {
    listing.list.query.mockResolvedValue([]);

    const platform = makePlatform();

    renderHook(() => useListings(platform, previewFilter));
    renderHook(() => useListings(platform, liosFilter));

    await waitFor(() => expect(listing.list.query).toHaveBeenCalledTimes(2));
    expect(listing.list.query.mock.calls).toEqual([
      [{ limit: 6, sortBy: '-created', availableFor: ['guests', 'team'] }],
      [{ limit: 6, sortBy: 'created', availableFor: ['guests'] }],
    ]);
  });

  it('never shows the previous filter, and a failed read is an empty list', async () => {
    let rejectReload: (error: Error) => void = () => {};
    listing.list.query.mockResolvedValueOnce([dorm]);
    listing.list.query.mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectReload = reject;
      }),
    );
    const platform = makePlatform();

    const { result, rerender } = renderHook(
      ({ filter }) => useListings(platform, filter),
      { initialProps: { filter: adminFilter } },
    );
    await waitFor(() => expect(result.current?.count()).toBe(1));
    rerender({ filter: previewFilter });
    expect(result.current).toBeUndefined();

    rejectReload(new Error('boom'));
    await waitFor(() => expect(result.current?.count()).toBe(0));
  });

  it('stores each listing it can read by id, skipping the failures', async () => {
    const platform = makePlatform();
    listing.get.query.mockImplementation(({ idOrSlug }) =>
      idOrSlug === 'l1' ? Promise.resolve(dorm) : Promise.reject(notFound()),
    );

    await storeListingsByIds(platform, ['l1', 'gone']);

    expect(listing.get.query.mock.calls).toEqual([
      [{ idOrSlug: 'l1' }],
      [{ idOrSlug: 'gone' }],
    ]);
    expect(platform.listing.set.mock.calls).toEqual([[dorm]]);
    expect(platform.listing.get).not.toHaveBeenCalled();
  });

  it('stores one listing, and nothing when the read fails', async () => {
    const platform = makePlatform();
    listing.get.query.mockResolvedValueOnce(dorm);
    listing.get.query.mockRejectedValueOnce(notFound());

    await storeListing(platform, 'l1');
    await storeListing(platform, 'gone');

    expect(platform.listing.set.mock.calls).toEqual([[dorm]]);
    expect(platform.listing.getOne).not.toHaveBeenCalled();
  });

  describe('listingEditModelBackend', () => {
    it('loads by id or slug', async () => {
      listing.get.query.mockResolvedValue(dorm);

      await expect(listingEditModelBackend().load!('l1')).resolves.toBe(dorm);
      expect(listing.get.query).toHaveBeenCalledWith({ idOrSlug: 'l1' });
    });

    it('creates without an id and updates with one', async () => {
      listing.create.mutate.mockResolvedValue(dorm);
      listing.update.mutate.mockResolvedValue(dorm);
      const { save } = listingEditModelBackend();

      await save!({ name: 'Dorm' });
      await save!({ name: 'Dorm' }, 'l1');

      expect(listing.create.mutate).toHaveBeenCalledWith({ name: 'Dorm' });
      expect(listing.update.mutate).toHaveBeenCalledWith({
        idOrSlug: 'l1',
        data: { name: 'Dorm' },
      });
    });

    it('removes by id', async () => {
      listing.remove.mutate.mockResolvedValue({ deleted: true });

      await expect(listingEditModelBackend().remove!('l1')).resolves.toBe(
        undefined,
      );
      expect(listing.remove.mutate).toHaveBeenCalledWith({ id: 'l1' });
    });

    it('rejects with the error EditModel already knows how to show', async () => {
      listing.update.mutate.mockRejectedValue(notFound());

      await expect(
        listingEditModelBackend().save!({}, 'gone'),
      ).rejects.toMatchObject({ message: 'Listing not found' });
    });
  });
});

// The filters the pages send: residencies by id; the earthbound pages and the lios home by audience.
const residenciesFilter = {
  where: { _id: { $in: ['l1', 'l2', 'l1'] } },
  limit: 50,
};
const guestFilter = { where: { availableFor: { $in: ['guests'] } } };
const teamFilter = { where: { availableFor: { $in: ['guests', 'team'] } } };

describe('loadListings', () => {
  it.each([
    [guestFilter, { sortBy: '-created', availableFor: ['guests'] }],
    [teamFilter, { sortBy: '-created', availableFor: ['guests', 'team'] }],
  ])('loads listing.list under the store key: %j', async (filter, input) => {
    listing.list.query.mockResolvedValue([dorm]);
    const platform = makePlatform();

    await loadListings(platform, filter);

    expect(platform.listing.get).toHaveBeenCalledWith(filter, {
      load: expect.any(Function),
    });
    await expect(platform.listing.get.mock.calls[0][1].load()).resolves.toEqual(
      [dorm],
    );
    expect(listing.list.query.mock.calls).toEqual([[input]]);
  });

  it('loads each listing of an id filter once, leaving out the ones it cannot read', async () => {
    listing.get.query.mockImplementation(({ idOrSlug }) =>
      idOrSlug === 'l1' ? Promise.resolve(dorm) : Promise.reject(notFound()),
    );
    const platform = makePlatform();

    await loadListings(platform, residenciesFilter);

    await expect(platform.listing.get.mock.calls[0][1].load()).resolves.toEqual(
      [dorm],
    );
    expect(listing.get.query.mock.calls).toEqual([
      [{ idOrSlug: 'l1' }],
      [{ idOrSlug: 'l2' }],
    ]);
    expect(listing.list.query).not.toHaveBeenCalled();
  });

  it('rejects the load as an API error when listing.list fails', async () => {
    listing.list.query.mockRejectedValue(notFound());
    const platform = makePlatform();

    await loadListings(platform, guestFilter);

    await expect(
      platform.listing.get.mock.calls[0][1].load(),
    ).rejects.toMatchObject({ response: { status: 404 } });
  });
});
