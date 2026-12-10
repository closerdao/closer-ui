'use client';

import { type ReactNode, useState } from 'react';

import { QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';

import { getQueryClient } from '../_lib/query';

export default function Providers({
  children,
  messages,
  timeZone,
}: {
  children: ReactNode;
  messages: Record<string, string>;
  timeZone: string;
}) {
  const [client] = useState(getQueryClient);
  return (
    <NextIntlClientProvider locale="en" messages={messages} timeZone={timeZone}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </NextIntlClientProvider>
  );
}
