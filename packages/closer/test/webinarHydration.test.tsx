import React from 'react';
import { renderToString } from 'react-dom/server';

import Webinar from '../components/Webinar';

import { NextIntlClientProvider } from 'next-intl';

import { renderWithNextIntl } from './utils';

jest.mock('../components/TurnstileWidget', () => () => null);

const schedule = {
  enabled: true,
  weekDay: 'monday',
  weekPosition: 'first',
  time: '10:00',
  timezone: 'Europe/Lisbon',
};

describe('Webinar date', () => {
  it('leaves the viewer-local date out of the server HTML', () => {
    const html = renderToString(
      <NextIntlClientProvider locale="en" messages={{}} onError={() => {}}>
        <Webinar schedule={schedule} />
      </NextIntlClientProvider>,
    );
    expect(html).not.toMatch(/\d{1,2}:\d{2} [AP]M/);
  });

  it('shows the date once mounted', () => {
    const { container } = renderWithNextIntl(<Webinar schedule={schedule} />);
    expect(container.textContent).toMatch(/\d{1,2}:\d{2} [AP]M/);
  });
});
