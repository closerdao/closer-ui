/**
 * @jest-environment node
 */
import Loadable from 'next/dist/shared/lib/loadable.shared-runtime';

import { renderToString } from 'react-dom/server';

import LocaleMessagesNextIntlBridge from '../../components/LocaleMessagesNextIntlBridge';

import { useTranslations } from 'next-intl';

import { catalogKey } from '../localeCatalogs';

jest.mock('next/router', () => ({ useRouter: jest.fn() }));

const { useRouter } = jest.requireMock('next/router');

describe('catalogKey', () => {
  it.each([
    ['tdf', 'pt', 'tdf:pt'],
    ['tdf', 'en', 'tdf:en'],
    ['tdf', undefined, 'tdf:en'],
    ['lios', 'pl', 'lios:pl'],
    ['lios', 'en', 'lios:en'],
    ['earthbound', 'en', 'earthbound:en'],
    ['closer', 'en', 'closer:en'],
    ['some-village', 'en', 'village:en'],
    ['some-village', 'pt', 'village:pt'],
    ['some-village', 'pl', 'village:pl'],
    ['some-village', 'de', 'village:en'],
    [undefined, 'en', 'village:en'],
  ])('%s/%s -> %s', (appName, locale, key) => {
    expect(catalogKey(locale, appName)).toBe(key);
  });
});

describe('server render', () => {
  const appName = process.env.NEXT_PUBLIC_APP_NAME;
  afterAll(() => {
    process.env.NEXT_PUBLIC_APP_NAME = appName;
  });

  const Save = () => <p>{useTranslations()('generic_save_button')}</p>;

  it('has the translated text in the HTML once Next has preloaded dynamic imports', async () => {
    process.env.NEXT_PUBLIC_APP_NAME = 'tdf';
    useRouter.mockReturnValue({ locale: 'pt' });
    await Loadable.preloadAll();

    const html = renderToString(
      <LocaleMessagesNextIntlBridge timeZone="UTC">
        <Save />
      </LocaleMessagesNextIntlBridge>,
    );

    expect(html).toContain('Guardar');
    expect(html).not.toContain('generic_save_button');
  });
});
