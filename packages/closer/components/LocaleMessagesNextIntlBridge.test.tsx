import { useRouter } from 'next/router';

import { render, screen } from '@testing-library/react';
import { useTranslations } from 'next-intl';

import LocaleMessagesNextIntlBridge from './LocaleMessagesNextIntlBridge';

const Save = () => <p>{useTranslations()('generic_save_button')}</p>;

const ui = () => (
  <LocaleMessagesNextIntlBridge timeZone="UTC">
    <Save />
  </LocaleMessagesNextIntlBridge>
);

const appName = process.env.NEXT_PUBLIC_APP_NAME;
beforeAll(() => {
  process.env.NEXT_PUBLIC_APP_NAME = 'tdf';
});
afterAll(() => {
  process.env.NEXT_PUBLIC_APP_NAME = appName;
});

const setLocale = (locale: string) =>
  (useRouter as jest.Mock).mockReturnValue({ locale });

it('loads the catalog for the router locale', async () => {
  setLocale('en');
  render(ui());

  expect(await screen.findByText('Save')).toBeInTheDocument();
});

it('keeps the current text while a switched locale loads, then shows it', async () => {
  setLocale('en');
  const view = render(ui());
  await screen.findByText('Save');

  setLocale('pt');
  view.rerender(ui());
  expect(screen.getByText('Save')).toBeInTheDocument();
  expect(await screen.findByText('Guardar')).toBeInTheDocument();

  setLocale('en');
  view.rerender(ui());
  expect(screen.getByText('Save')).toBeInTheDocument();
});
