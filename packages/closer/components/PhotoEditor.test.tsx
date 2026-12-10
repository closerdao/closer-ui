import React from 'react';

import { fireEvent, screen, waitFor } from '@testing-library/react';

import { renderWithNextIntl } from '../test/utils';
import PhotoEditor from './PhotoEditor';

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { _id: 'u1' },
    refetchUser: jest.fn(),
  }),
}));

jest.mock('../utils/trpc', () => require('../test/trpcMock').mockTrpcModule());

const fetchMock = jest.fn();
const realFetch = global.fetch;

const FIRST_ID = '507f1f77bcf86cd799439011';
const SECOND_ID = '507f1f77bcf86cd799439012';

const fileInput = () =>
  document.querySelector('input[type="file"]') as HTMLInputElement;

const drop = (files: File[]) => {
  Object.defineProperty(fileInput(), 'files', { value: files });
  fireEvent.change(fileInput());
};

const png = (name: string) => new File(['x'], name, { type: 'image/png' });

beforeEach(() => {
  process.env.NEXT_PUBLIC_TRPC_URL = 'http://api.test/trpc';
  global.fetch = fetchMock;
  fetchMock.mockReset();
  [FIRST_ID, SECOND_ID].forEach((_id) =>
    fetchMock.mockResolvedValueOnce({
      status: 201,
      ok: true,
      json: async () => ({ results: { _id } }),
    }),
  );
});
afterEach(() => {
  delete process.env.NEXT_PUBLIC_TRPC_URL;
  global.fetch = realFetch;
});

describe('PhotoEditor', () => {
  it('stores the uploaded photo id', async () => {
    const onChange = jest.fn();
    renderWithNextIntl(<PhotoEditor onChange={onChange} />);

    drop([png('one.png')]);

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(FIRST_ID));
    expect(screen.getByRole('img').getAttribute('src')).toContain(
      `${FIRST_ID}-profile-sm.jpg`,
    );
  });

  it('takes one file, so several never store an id array', async () => {
    const onChange = jest.fn();
    renderWithNextIntl(<PhotoEditor onChange={onChange} />);

    expect(fileInput().multiple).toBe(false);

    drop([png('one.png'), png('two.png')]);

    await waitFor(() => expect(fetchMock).not.toHaveBeenCalled());
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('img')).toBeNull();
  });
});
