import React from 'react';

import Reviews from '../components/Reviews';
import CustomReviews from '../components/custom-pages/CustomReviews';

import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { ConfigProvider } from '../contexts/config';
import { useTokenSymbol } from '../hooks/useTokenSymbol';
import messagesBase from '../locales/base-en.json';
import messagesTdf from '../locales/tdf/en.json';

const renderAs = (
  appName: 'tdf' | 'my-village',
  ui: React.ReactElement,
  config: Record<string, unknown> = {},
) =>
  render(
    <ConfigProvider config={{ APP_NAME: appName, ...config }}>
      <NextIntlClientProvider
        locale="en"
        messages={
          appName === 'tdf' ? { ...messagesBase, ...messagesTdf } : messagesBase
        }
        timeZone="Europe/Lisbon"
        onError={() => {}}
      >
        {ui}
      </NextIntlClientProvider>
    </ConfigProvider>,
  );

const Symbol = () => <span data-testid="symbol">{useTokenSymbol()}</span>;

describe('token copy on a village vs TDF', () => {
  afterEach(cleanup);

  it('shows the configured booking token, with or without its $', () => {
    renderAs('my-village', <Symbol />, { token: { bookingToken: 'SUN' } });
    expect(screen.getByTestId('symbol').textContent).toBe('$SUN');
    cleanup();
    renderAs('my-village', <Symbol />, { token: { bookingToken: '$SUN' } });
    expect(screen.getByTestId('symbol').textContent).toBe('$SUN');
  });

  it('falls back to the dictionary: neutral on a village, $TDF on TDF', () => {
    renderAs('my-village', <Symbol />);
    expect(screen.getByTestId('symbol').textContent).toBe('Token');
    cleanup();
    renderAs('tdf', <Symbol />);
    expect(screen.getByTestId('symbol').textContent).toBe('$TDF');
  });

  it("shows TDF's testimonials on TDF only", () => {
    renderAs('tdf', <Reviews shuffle={false} limit={8} />);
    expect(screen.getByText(/Traditional Dream Factory/)).toBeTruthy();
    cleanup();
    const village = renderAs('my-village', <Reviews />);
    expect(village.container.textContent).toBe('');
  });

  it('renders no wrapper for an empty reviews block on a village', () => {
    const village = renderAs('my-village', <CustomReviews />);
    expect(village.container.innerHTML).toBe('');
  });
});
