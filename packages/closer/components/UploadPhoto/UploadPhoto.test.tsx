import React from 'react';

import { fireEvent, waitFor } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import UploadPhoto from './UploadPhoto';

jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { _id: 'u1' },
    refetchUser: jest.fn(),
  }),
}));

jest.mock('../../utils/trpc', () => ({
  ...jest.requireActual('../../utils/trpc'),
  trpc: { user: { updateMe: { mutate: jest.fn() } } },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-require-imports
const { trpc } = require('../../utils/trpc');
const fetchMock = jest.fn();
const realFetch = global.fetch;

const PHOTO_ID = '507f1f77bcf86cd799439011';

const drop = (files: File[]) => {
  const input = document.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: files });
  fireEvent.change(input);
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_TRPC_URL = 'http://api.test/trpc';
  global.fetch = fetchMock;
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({
    status: 201,
    ok: true,
    json: async () => ({ results: { _id: PHOTO_ID } }),
  });
  trpc.user.updateMe.mutate.mockReset();
  trpc.user.updateMe.mutate.mockResolvedValue({});
});
afterEach(() => {
  delete process.env.NEXT_PUBLIC_TRPC_URL;
  global.fetch = realFetch;
});

describe('UploadPhoto', () => {
  // Regression: the PATCH sent `photo: [id]`. Mongoose unwraps that, but the
  // API's safeWrite (non-admin writes) rejects a one-element array for a
  // single ObjectId field, so only admins could change their photo.
  it('patches a single-id photo field with the id string, not an array', async () => {
    const onSave = jest.fn();
    renderWithNextIntl(
      <UploadPhoto model="user" id="u1" onSave={onSave} isPrompt />,
    );

    drop([new File(['x'], 'me.png', { type: 'image/png' })]);

    await waitFor(() =>
      expect(trpc.user.updateMe.mutate).toHaveBeenCalledTimes(1),
    );
    expect(trpc.user.updateMe.mutate).toHaveBeenCalledWith({
      photo: PHOTO_ID,
    });
    expect(onSave).toHaveBeenCalledWith(PHOTO_ID);
  });
});
