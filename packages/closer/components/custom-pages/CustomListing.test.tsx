import React from 'react';

import { screen } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import CustomListing from './CustomListing';

const content = {
  title: 'What happens here',
  description: '',
  items: [
    {
      title: 'Stay',
      text: '<p>Book a room</p>',
      imageUrl: '',
      price: 0,
      cta: { text: 'Book', url: '/stay' },
    },
    {
      title: 'Learn',
      text: '<p>Join an event</p>',
      imageUrl: '',
      price: 0,
      cta: { text: 'Events', url: '/events' },
    },
  ],
};

describe('CustomListing', () => {
  it('sizes items with CSS breakpoints instead of measuring the window', () => {
    renderWithNextIntl(
      <CustomListing content={content} settings={{ numColumns: 2 }} />,
    );

    const item = screen
      .getByRole('heading', { name: 'Stay' })
      .closest('.text-center') as HTMLElement;
    expect(item).toHaveClass(
      'w-[calc(100%_-_30px)]',
      'sm:w-[var(--listing-item-width)]',
    );
    expect(item.style.width).toBe('');
    expect(item.style.getPropertyValue('--listing-item-width')).toBe(
      'calc(50% - 30px)',
    );
  });

  it('falls back to three columns', () => {
    renderWithNextIntl(
      <CustomListing content={content} settings={{ numColumns: 0 }} />,
    );

    const item = screen
      .getByRole('heading', { name: 'Learn' })
      .closest('.text-center') as HTMLElement;
    expect(item.style.getPropertyValue('--listing-item-width')).toBe(
      `calc(${100 / 3}% - 30px)`,
    );
  });

  it('the card button is one link across its whole area', () => {
    renderWithNextIntl(
      <CustomListing
        content={content}
        settings={{ numColumns: 3, isColorful: true }}
      />,
    );

    const cta = screen.getByRole('link', { name: 'Book' });
    expect(cta).toHaveAttribute('href', '/stay');
    expect(cta.closest('button')).toBeNull();
    expect(cta).toHaveClass('w-full', 'rounded-full', 'bg-accent-alt');
  });
});
