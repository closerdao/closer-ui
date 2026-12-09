import Link from 'next/link';

import { useEffect, useState } from 'react';

import dayjs from 'dayjs';
import { useTranslations } from 'next-intl';

import type { TokenCreditAwardStay } from '../../types/stay';
import { priceFormat } from '../../utils/helpers';
import { getTokenCreditAwardStays } from '../../utils/stays.api';
import { hostChangeActionLabel } from '../booking/hostActions/hostChangeLog.helpers';

const TokenCreditAwardStays = () => {
  const t = useTranslations();
  const [stays, setStays] = useState<TokenCreditAwardStay[]>([]);

  useEffect(() => {
    let cancelled = false;
    getTokenCreditAwardStays()
      .then((results) => {
        if (!cancelled) setStays(results);
      })
      // Not a host, or the API lacks this read: the settling card simply shows no list.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!stays.length) return null;

  return (
    <div className="flex flex-col gap-1 text-sm">
      <p className="font-medium">
        {hostChangeActionLabel('stranded-token-credit', t)} ({stays.length})
      </p>
      <ul className="flex flex-col gap-1">
        {stays.map((stay) => (
          <li key={stay._id}>
            <Link href={`/stay/${stay._id}`} className="underline">
              {dayjs(stay.start).format('DD MMM')}
            </Link>
            {stay.tokenCreditAwards.map((award, index) => (
              <span key={index} className="text-disabled">
                {' '}
                —{' '}
                {t('dashboard_settling_token_credit_award', {
                  date: dayjs(award.at).format('DD MMM'),
                  credits: priceFormat(award.amount, 'credits'),
                  nights: award.nights,
                })}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default TokenCreditAwardStays;
