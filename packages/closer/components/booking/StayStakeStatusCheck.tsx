import { useEffect, useState } from 'react';

import { useTranslations } from 'next-intl';

import { useAuth } from '../../contexts/auth';
import type { Stay } from '../../types/stay';
import { isFeatureEnvEnabled } from '../../utils/featureRegistry';
import {
  clearPendingStayTokenStake,
  hasPendingStayTokenStake,
} from '../../utils/stayTokenStakePendingStorage';
import {
  awaitsHeldStake,
  isStayAwaitingHostApproval,
  isStayCheckoutDraft,
  stakeStayTokens,
  stayUsesTokenAccommodation,
} from '../../utils/stays.api';
import { Information } from '../ui';
import Button from '../ui/Button';
import { StakeErrorDetails } from './StakeErrorDetails';

const canCheckStakeStatus = (
  stay: Stay,
  user: { _id?: string; walletAddress?: string } | null | undefined,
) =>
  isFeatureEnvEnabled('web3Booking') &&
  Boolean(user?.walletAddress) &&
  String(user?._id) === String(stay.createdBy) &&
  !isStayCheckoutDraft(stay) &&
  !isStayAwaitingHostApproval(stay) &&
  (stayUsesTokenAccommodation(stay) || awaitsHeldStake(stay));

export function StayStakeStatusCheck({
  stay,
  disabled = false,
  onChecked,
}: {
  stay: Stay;
  disabled?: boolean;
  onChecked: () => Promise<unknown>;
}) {
  const t = useTranslations();
  const { user } = useAuth();
  const [isChecking, setIsChecking] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  const [hasPendingStake, setHasPendingStake] = useState(false);

  // sessionStorage is client-only, and the stake modal writes or clears it between renders.
  useEffect(() => {
    setHasPendingStake(hasPendingStayTokenStake(stay._id));
    setFailure(null);
  }, [stay]);

  useEffect(() => {
    setIsVerified(false);
    setFailure(null);
  }, [stay._id]);

  if (!canCheckStakeStatus(stay, user)) return null;

  const check = async () => {
    if (isChecking || disabled) return;
    setIsChecking(true);
    setIsVerified(false);
    setFailure(null);
    let verified = false;
    try {
      const result = await stakeStayTokens(stay._id, '', {
        syncBookingAlreadyOnChain: true,
      });
      verified = result?.verified === true;
      if (!verified) setFailure({ error: null });
    } catch (err) {
      setFailure({ error: err });
    } finally {
      setIsChecking(false);
    }
    if (!verified) return;
    clearPendingStayTokenStake(stay._id);
    setHasPendingStake(false);
    setIsVerified(true);
    await onChecked().catch(() => {});
  };

  return (
    <div className="mb-4 flex flex-col gap-2">
      {hasPendingStake && !isVerified && (
        <Information>{t('stay_stake_check_pending')}</Information>
      )}
      {isVerified && (
        <div role="status">
          <Information>{t('stay_stake_check_verified')}</Information>
        </div>
      )}
      {failure ? (
        <StakeErrorDetails
          error={failure.error}
          onRetry={() => void check()}
          isRetrying={isChecking}
          disabled={disabled}
        />
      ) : (
        <Button
          onClick={() => void check()}
          variant="secondary"
          size="small"
          isFullWidth={false}
          isEnabled={!isChecking && !disabled}
          isLoading={isChecking}
          className="!normal-case tracking-normal min-h-[36px] text-sm"
        >
          {t('stay_stake_check_button')}
        </Button>
      )}
    </div>
  );
}
