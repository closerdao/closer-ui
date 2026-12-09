import { useState } from 'react';

import dayjs from 'dayjs';
import { useTranslations } from 'next-intl';

import type { CryptoPaymentClaim, StayMoney } from '../../../types/stay';
import {
  FIAT_EPSILON,
  decideStayCryptoClaim,
  formatStayMoney,
} from '../../../utils/stays.api';
import { getTransactionExplorerUrl } from '../../../utils/transactionExplorerUrl';
import { Button } from '../../ui';
import { Textarea } from '../../ui/textarea';
import BookingSurface from '../bookingSurface';
import HostReasonModal from './hostReasonModal';

interface Props {
  stayId: string;
  claims: CryptoPaymentClaim[];
  currency: StayMoney['cur'];
  isAdmin: boolean;
  onDone: () => void | Promise<void>;
}

type Decision = { decision: 'approve' | 'reject'; txHash: string };

const CryptoPaymentClaimsPanel = ({
  stayId,
  claims,
  currency,
  isAdmin,
  onDone,
}: Props) => {
  const t = useTranslations();
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const [reason, setReason] = useState('');
  const pending = claims.filter(
    (claim): claim is CryptoPaymentClaim & { txHash: string } =>
      claim.status === 'pending' && Boolean(claim.txHash),
  );
  if (pending.length === 0) return null;

  const money = (val: number) => formatStayMoney({ val, cur: currency });

  const amounts = (claim: CryptoPaymentClaim) => {
    const received = claim.receivedAmount ?? 0;
    const owed = claim.owedAmount ?? 0;
    const diff = Math.round((received - owed) * 100) / 100;
    return (
      <>
        <p>
          {t('crypto_claim_host_amounts', {
            received: money(received),
            owed: money(owed),
          })}
        </p>
        <p className={claim.exactMatch ? '' : 'font-semibold text-error'}>
          {claim.exactMatch
            ? t('crypto_claim_host_exact')
            : t(
                diff > 0 ? 'crypto_claim_host_over' : 'crypto_claim_host_short',
                {
                  amount: money(Math.abs(diff)),
                },
              )}
        </p>
        {owed <= FIAT_EPSILON && (
          <p className="font-semibold text-error">
            {t('stay_crypto_nothing_owed')}
          </p>
        )}
      </>
    );
  };

  const open = (decision: Decision['decision'], txHash: string) => {
    setReason('');
    setDeciding({ decision, txHash });
  };

  const decidingClaim = pending.find(
    (claim) => claim.txHash === deciding?.txHash,
  );

  return (
    <BookingSurface tone="banner" padding="md" className="flex flex-col gap-4">
      <p className="text-sm font-medium">{t('crypto_claim_host_title')}</p>
      {pending.map((claim) => (
        <div key={claim.txHash} className="flex flex-col gap-1 text-sm">
          {amounts(claim)}
          <p className="break-all text-xs">
            {t('crypto_claim_host_sender', { sender: claim.sender || '?' })}
          </p>
          {claim.senderIsGuestWallet !== true && (
            <p className="text-xs font-semibold text-error">
              {t('crypto_claim_host_not_guest_wallet')}
            </p>
          )}
          <p className="text-xs text-disabled">
            {t('crypto_claim_host_sent', {
              sent: claim.blockTime
                ? dayjs(claim.blockTime).format('DD/MM/YYYY HH:mm')
                : '?',
            })}
          </p>
          <a
            className="break-all text-xs underline"
            href={getTransactionExplorerUrl(claim.txHash)}
            target="_blank"
            rel="noreferrer"
          >
            {claim.txHash}
          </a>
          {claim.claimedElsewhere && (
            <p className="text-xs font-semibold text-error">
              {t('crypto_claim_host_claimed_elsewhere')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="small"
              isFullWidth={false}
              isEnabled={isAdmin || !claim.claimedElsewhere}
              onClick={() => open('approve', claim.txHash)}
            >
              {t('crypto_claim_host_approve')}
            </Button>
            <Button
              variant="secondary"
              size="small"
              isFullWidth={false}
              onClick={() => open('reject', claim.txHash)}
            >
              {t('crypto_claim_host_reject')}
            </Button>
          </div>
        </div>
      ))}
      {deciding && decidingClaim && (
        <HostReasonModal
          title={t(`crypto_claim_host_${deciding.decision}`)}
          withReason={false}
          canSubmit={deciding.decision === 'approve' || Boolean(reason.trim())}
          onClose={() => setDeciding(null)}
          onSubmit={async () => {
            await decideStayCryptoClaim(
              stayId,
              deciding.decision,
              deciding.txHash,
              reason.trim() || undefined,
            );
            await onDone();
          }}
        >
          <div className="flex flex-col gap-1 text-sm">
            {amounts(decidingClaim)}
          </div>
          <label
            className="flex flex-col gap-1 text-sm"
            htmlFor="crypto-claim-reason"
          >
            <span className="font-medium">
              {t(`crypto_claim_host_${deciding.decision}_reason`)}
            </span>
            <Textarea
              id="crypto-claim-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
        </HostReasonModal>
      )}
    </BookingSurface>
  );
};

export default CryptoPaymentClaimsPanel;
