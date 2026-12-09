import React from 'react';

import { screen } from '@testing-library/react';

import { renderWithNextIntl } from '../test/utils';
import { Event } from '../types';
import EventPreview from './EventPreview';

const event = {
  _id: 'e1',
  slug: 'fest',
  name: 'Fest',
  start: '2026-12-20T10:00:00Z',
  end: '2026-12-20T18:00:00Z',
} as unknown as Event;

describe('EventPreview', () => {
  it.each([
    ['photo', { photo: 'p1' }],
    ['visual', { visual: 'https://cdn.test/v.jpg' }],
  ])('lazy-loads the card %s', (_, media) => {
    renderWithNextIntl(<EventPreview event={{ ...event, ...media }} />);

    expect(screen.getByRole('img', { name: 'Fest' })).toHaveAttribute(
      'loading',
      'lazy',
    );
  });
});
