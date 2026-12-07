import React from 'react';

import { render, screen } from '@testing-library/react';

import ApiUrlWarning from './ApiUrlWarning';

const env = { ...process.env };
afterEach(() => {
  process.env = { ...env };
});

it('names a missing tRPC URL', () => {
  process.env.NEXT_PUBLIC_API_URL = 'https://api.example.com';
  delete process.env.NEXT_PUBLIC_TRPC_URL;
  render(<ApiUrlWarning />);

  expect(screen.getByRole('alert')).toHaveTextContent(
    'NEXT_PUBLIC_TRPC_URL is not set.',
  );
});

it('stays hidden when both URLs are set', () => {
  process.env.NEXT_PUBLIC_API_URL = 'https://api.example.com';
  process.env.NEXT_PUBLIC_TRPC_URL = 'https://api.example.com/trpc';
  render(<ApiUrlWarning />);

  expect(screen.queryByRole('alert')).toBeNull();
});
