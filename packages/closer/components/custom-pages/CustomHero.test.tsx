import React from 'react';

import { renderWithNextIntl } from '../../test/utils';
import CustomHero from './CustomHero';

const imageProps = jest.fn();
jest.mock('./SafeCustomPageImage', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    imageProps(props);
    return null;
  },
}));

const renderHero = (isFirstSection?: boolean) =>
  renderWithNextIntl(
    <CustomHero
      settings={{ alignText: 'center' }}
      content={{ title: 'Welcome', body: '', imageUrl: '/hero.jpg' }}
      isFirstSection={isFirstSection}
    />,
  );

describe('CustomHero', () => {
  beforeEach(() => imageProps.mockClear());

  it('preloads the image when it is the first section', () => {
    renderHero(true);
    expect(imageProps).toHaveBeenCalledWith(
      expect.objectContaining({
        preload: true,
        fetchPriority: 'high',
        sizes: '100vw',
      }),
    );
  });

  it('leaves the image lazy further down the page', () => {
    renderHero();
    expect(imageProps.mock.calls[0][0].preload).toBeFalsy();
  });
});
