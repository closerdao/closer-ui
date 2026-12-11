import { Barlow, Playfair_Display } from 'next/font/google';

import type { ReactNode } from 'react';

import { setRequestLocale } from 'next-intl/server';

import '../../landing.css';

const barlow = Barlow({ subsets: ['latin'], weight: ['400', '700', '900'] });
const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-heading',
});

export default async function RootLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <html lang={locale} className={playfair.variable}>
      <body className={barlow.className}>{children}</body>
    </html>
  );
}
