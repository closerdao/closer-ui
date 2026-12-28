import { screen } from '@testing-library/react';

import { renderWithNextIntl } from '../test/utils';
import Navigation from './Navigation';

jest.mock('next/router', () => ({
  useRouter: () => ({ events: { on: jest.fn(), off: jest.fn() } }),
}));

jest.mock('../hooks/useConfig', () => ({
  useConfig: () => ({ APP_NAME: 'earthbound' }),
}));

jest.mock('../contexts/auth', () => ({
  useAuth: () => ({ isAuthenticated: false, user: null }),
}));

jest.mock('../hooks/usePageMenuSections', () => ({
  usePageMenuSections: () => [],
}));

describe('Navigation', () => {
  it('the header join button is one link across its whole area', () => {
    renderWithNextIntl(<Navigation />);

    const join = screen.getByRole('link', { name: 'Join us' });
    expect(join).toHaveAttribute('href', '/#how-to-join');
    expect(join.closest('button')).toBeNull();
    expect(join).toHaveClass('bg-accent-alt', 'rounded-full', 'min-h-[32px]');
  });
});
