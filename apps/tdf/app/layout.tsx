import { Barlow, Playfair_Display } from 'next/font/google';

import type { ReactNode } from 'react';

import './landing.css';

const barlow = Barlow({ subsets: ['latin'], weight: ['400', '700', '900'] });
const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-heading',
});

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={playfair.variable}>
      <body className={barlow.className}>{children}</body>
    </html>
  );
}
