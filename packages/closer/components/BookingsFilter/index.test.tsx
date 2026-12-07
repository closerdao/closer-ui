import React from 'react';

import { fireEvent, screen, waitFor } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import BookingsFilter from './index';

describe('BookingsFilter', () => {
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

  describe('host list query', () => {
    const defaultWhere = { status: { $nin: ['open', 'draft'] } };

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

    it('sends the search term trimmed', async () => {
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
    });

    const renderSearch = () => {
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
      const type = (value: string) =>
        fireEvent.change(screen.getByPlaceholderText(/guest name/i), {
          target: { value },
        });
      return { setQuery, type };
    };

    it('waits for the typing to stop before searching', async () => {
      const { setQuery, type } = renderSearch();

      type('A');
      type('An');
      type('Ana');

      await waitFor(() => {
        expect(lastQuery(setQuery).hostList.search).toBe('Ana');
      });
      const searched = setQuery.mock.calls
        .map(([query]) => query.hostList.search)
        .filter(Boolean);
      expect(new Set(searched)).toEqual(new Set(['Ana']));
    });

    it('lists every booking again once the search is cleared', async () => {
      const { setQuery, type } = renderSearch();

      type('Ana');
      await waitFor(() => {
        expect(lastQuery(setQuery).hostList.search).toBe('Ana');
      });
      type('');

      await waitFor(() => {
        expect(lastQuery(setQuery)).toEqual({
          hostList: {
            excludeStatuses: ['open', 'draft'],
            limit: 36,
            sortBy: '-created',
            page: 1,
          },
        });
      });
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
