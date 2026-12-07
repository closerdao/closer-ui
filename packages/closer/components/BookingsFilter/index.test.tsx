import React from 'react';

import { fireEvent, screen, waitFor } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import { isTrpcEnabled } from '../../utils/trpc';
import BookingsFilter from './index';

jest.mock('../../utils/searchUser', () => ({
  fetchUsersBySearchQuery: jest.fn(),
}));

jest.mock('../../utils/trpc', () => ({
  ...jest.requireActual('../../utils/trpc'),
  isTrpcEnabled: jest.fn(() => false),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { fetchUsersBySearchQuery } = require('../../utils/searchUser');

describe('BookingsFilter', () => {
  beforeEach(() => {
    (fetchUsersBySearchQuery as jest.Mock).mockReset();
    (fetchUsersBySearchQuery as jest.Mock).mockResolvedValue([]);
  });

  it('should render the component and show proper controls', () => {
    renderWithNextIntl(
      <BookingsFilter
        setPage={jest.fn()}
        page={1}
        defaultWhere={{}}
        setFilter={jest.fn()}
        setQuery={jest.fn()}
      />,
    );

    const bookingNumberInput = screen.getByPlaceholderText(/booking id/i);
    const arrivalButton = screen.getByRole('button', {
      name: /arrival/i,
    });
    const newestFirstButton = screen.getByRole('button', {
      name: /newest first/i,
    });
    const departureButton = screen.getByRole('button', {
      name: /departure/i,
    });
    const datesButton = screen.getByRole('button', {
      name: /select dates/i,
    });

    expect(bookingNumberInput).toBeInTheDocument();
    expect(bookingNumberInput).toBeEnabled();

    expect(arrivalButton).toBeInTheDocument();
    expect(arrivalButton).toBeEnabled();
    expect(newestFirstButton).toBeInTheDocument();
    expect(departureButton).toBeEnabled();
    expect(datesButton).toBeInTheDocument();
  });

  it('should apply the default where clause when no status is selected', () => {
    const setFilter = jest.fn();
    const defaultWhere = { status: { $nin: ['open', 'draft'] } };

    renderWithNextIntl(
      <BookingsFilter
        setPage={jest.fn()}
        page={1}
        defaultWhere={defaultWhere}
        setFilter={setFilter}
        setQuery={jest.fn()}
      />,
    );

    expect(setFilter).toHaveBeenCalledWith(
      expect.objectContaining({ where: defaultWhere }),
    );
  });

  it('should override the default where clause when drafts are selected', () => {
    const setFilter = jest.fn();
    const defaultWhere = { status: { $nin: ['open', 'draft'] } };

    renderWithNextIntl(
      <BookingsFilter
        setPage={jest.fn()}
        page={1}
        defaultWhere={defaultWhere}
        setFilter={setFilter}
        setQuery={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /filters/i }));
    fireEvent.change(screen.getAllByRole('combobox')[0], {
      target: { value: 'draft' },
    });

    const lastFilter = setFilter.mock.calls[setFilter.mock.calls.length - 1][0];
    expect(lastFilter.where).toEqual({ status: ['draft'] });
  });

  describe('with tRPC', () => {
    const defaultWhere = { status: { $nin: ['open', 'draft'] } };

    beforeEach(() => {
      (isTrpcEnabled as jest.Mock).mockReturnValue(true);
    });

    afterEach(() => {
      (isTrpcEnabled as jest.Mock).mockReturnValue(false);
    });

    const lastQuery = (setQuery: jest.Mock) =>
      setQuery.mock.calls[setQuery.mock.calls.length - 1][0];

    it('lists the non-draft bookings by default', () => {
      const setQuery = jest.fn();
      renderWithNextIntl(
        <BookingsFilter
          setPage={jest.fn()}
          page={2}
          defaultWhere={defaultWhere}
          setFilter={jest.fn()}
          setQuery={setQuery}
        />,
      );

      expect(lastQuery(setQuery)).toEqual({
        hostList: {
          excludeStatuses: ['open', 'draft'],
          limit: 36,
          sortBy: '-created',
          page: 2,
        },
      });
    });

    it('sends the search term as typed, without a guest lookup', async () => {
      const setQuery = jest.fn();
      renderWithNextIntl(
        <BookingsFilter
          setPage={jest.fn()}
          page={1}
          defaultWhere={defaultWhere}
          setFilter={jest.fn()}
          setQuery={setQuery}
        />,
      );

      fireEvent.change(screen.getByPlaceholderText(/guest name/i), {
        target: { value: ' Ana ' },
      });

      await waitFor(() => {
        expect(lastQuery(setQuery).hostList.search).toBe('Ana');
      });
      expect(fetchUsersBySearchQuery).not.toHaveBeenCalled();
    });

    it('sends a chosen status instead of the default exclusion', () => {
      const setQuery = jest.fn();
      renderWithNextIntl(
        <BookingsFilter
          setPage={jest.fn()}
          page={1}
          defaultWhere={defaultWhere}
          setFilter={jest.fn()}
          setQuery={setQuery}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /filters/i }));
      fireEvent.change(screen.getAllByRole('combobox')[0], {
        target: { value: 'draft' },
      });

      expect(lastQuery(setQuery).hostList).toMatchObject({
        statuses: ['draft'],
      });
      expect(lastQuery(setQuery).hostList).not.toHaveProperty(
        'excludeStatuses',
      );
    });
  });
});
