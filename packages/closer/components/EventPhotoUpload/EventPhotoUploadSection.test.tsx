import React from 'react';

import { fireEvent, waitFor } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import EventPhotoUploadSection from './EventPhotoUploadSection';

jest.mock('../EventPhoto', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../../utils/events', () => ({ updateEventPhoto: jest.fn() }));

// eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-require-imports
const { updateEventPhoto } = require('../../utils/events');

const PHOTO_ID = '507f1f77bcf86cd799439011';
const fetchMock = jest.fn();
const realFetch = global.fetch;

const drop = (files: File[]) => {
  const input = document.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: files });
  fireEvent.change(input);
};

beforeEach(() => {
  global.fetch = fetchMock;
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({
    status: 201,
    ok: true,
    json: async () => ({ results: { _id: PHOTO_ID } }),
  });
  updateEventPhoto.mockReset();
  updateEventPhoto.mockResolvedValue(undefined);
});
afterEach(() => {
  global.fetch = realFetch;
});

describe('EventPhotoUploadSection', () => {
  // Regression: `photo: [id]` is rejected by the API's safeWrite for
  // non-admin editors; the event's `photo` is a single ObjectId.
  it('patches the event photo with the id string, not an array', async () => {
    const setPhoto = jest.fn();
    renderWithNextIntl(
      <EventPhotoUploadSection
        event={{ _id: 'e1' }}
        photo={null}
        setPhoto={setPhoto}
        cdn=""
        canEditEvent
        isAuthenticated
        user={{ _id: 'u1' }}
      />,
    );

    drop([new File(['x'], 'cover.jpg', { type: 'image/jpeg' })]);

    await waitFor(() => expect(updateEventPhoto).toHaveBeenCalledTimes(1));
    expect(updateEventPhoto).toHaveBeenCalledWith('e1', PHOTO_ID);
    expect(setPhoto).toHaveBeenCalledWith(PHOTO_ID);
  });
});
