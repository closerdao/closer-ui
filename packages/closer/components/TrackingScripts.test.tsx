import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithNextIntl } from '../test/utils';
import AcceptCookies from './AcceptCookies';
import TrackingScripts from './TrackingScripts';

// The page-view hook reads next/router's `Router` singleton, which the router mock leaves out.
jest.mock('next/router', () => ({
  ...jest.requireActual('next-router-mock'),
  Router: { events: { on: jest.fn(), off: jest.fn() } },
}));

const PIXEL_ID = '1234567890';
const GA_ID = 'G-TEST123';
const RETURNING_GA_ID = 'G-RETURNING';

const trackerScripts = () =>
  Array.from(document.querySelectorAll('script')).filter((script) =>
    /googletagmanager|gtag\(|fbevents|fbq\(/.test(
      `${script.src} ${script.textContent}`,
    ),
  );

// next/script defers lazyOnload scripts to an idle callback.
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

const renderShell = async () => {
  const view = renderWithNextIntl(
    <>
      <AcceptCookies />
      <TrackingScripts facebookPixelId={PIXEL_ID} trackPageViews />
    </>,
  );
  await settle();
  return view;
};

describe('cookie choice and tracking scripts', () => {
  const savedGaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = GA_ID;
    document.cookie = 'CookieConsent=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    document.querySelectorAll('script').forEach((script) => script.remove());
  });

  afterAll(() => {
    if (savedGaId === undefined)
      delete process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
    else process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = savedGaId;
  });

  it('adds no tracking script before the visitor has chosen', async () => {
    await renderShell();

    expect(
      screen.getByRole('button', { name: 'Necessary only' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'OK' })).toBeInTheDocument();
    expect(trackerScripts()).toHaveLength(0);
  });

  it('adds no tracking script after "necessary only", and remembers the choice', async () => {
    const view = await renderShell();

    await userEvent.click(
      screen.getByRole('button', { name: 'Necessary only' }),
    );
    await settle();

    expect(trackerScripts()).toHaveLength(0);
    expect(document.cookie).toContain('CookieConsent=necessary');

    view.unmount();
    await renderShell();

    expect(
      screen.queryByRole('button', { name: 'Necessary only' }),
    ).not.toBeInTheDocument();
    expect(trackerScripts()).toHaveLength(0);
  });

  it('loads analytics and the pixel once the visitor accepts', async () => {
    await renderShell();

    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle();

    const added = trackerScripts()
      .map((script) => `${script.src} ${script.textContent}`)
      .join('\n');
    expect(added).toContain(`googletagmanager.com/gtag/js?id=${GA_ID}`);
    expect(added).toContain(`fbq('init',"${PIXEL_ID}")`);
    expect(document.cookie).toContain('CookieConsent=true');
  });

  it('loads them straight away for a visitor who accepted earlier', async () => {
    // next/script loads each src once per page, so this visit needs its own id.
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = RETURNING_GA_ID;
    document.cookie = 'CookieConsent=true';
    await renderShell();

    expect(
      screen.queryByRole('button', { name: 'OK' }),
    ).not.toBeInTheDocument();
    expect(trackerScripts().map((script) => script.src)).toContainEqual(
      expect.stringContaining(RETURNING_GA_ID),
    );
  });
});
