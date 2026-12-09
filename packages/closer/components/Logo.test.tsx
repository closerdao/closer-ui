import React from 'react';

import { render, screen } from '@testing-library/react';

import { useConfig } from '../hooks/useConfig';
import Logo from './Logo';

jest.unmock('next/image');
jest.mock('../hooks/useConfig', () => ({ useConfig: jest.fn() }));

const mockConfig = (config: Record<string, unknown>) =>
  (useConfig as jest.Mock).mockReturnValue({
    PLATFORM_NAME: 'Village',
    LOGO_HEADER: '/images/logo.png',
    ...config,
  });

describe('Logo', () => {
  it.each(['tdf', 'lios'])(
    'serves the %s header logo resized instead of the original file',
    (APP_NAME) => {
      mockConfig({ APP_NAME });

      render(<Logo />);

      const img = screen.getByRole('img', { name: 'Village' });
      expect(img.getAttribute('src')).toMatch(
        /^\/_next\/image\?url=%2Fimages%2Flogo\.png/,
      );
      expect(img).toHaveAttribute('sizes', '240px');
      expect(img).toHaveAttribute('loading', 'eager');
      expect(img).toHaveClass('h-12', 'w-auto');
    },
  );

  it('shows the platform name when there is no logo', () => {
    mockConfig({ APP_NAME: 'tdf', LOGO_HEADER: '' });

    render(<Logo />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('Village')).toBeInTheDocument();
  });
});
