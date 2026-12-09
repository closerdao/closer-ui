import { useTranslations } from 'next-intl';

import { formatStakeBookingErrorForUi } from '../../utils/stakeBookingError.helpers';
import { ErrorMessage } from '../ui';
import Button from '../ui/Button';

export function StakeErrorDetails({
  error,
  onRetry,
  isRetrying,
}: {
  error: unknown;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  const t = useTranslations();
  return (
    <div role="alert" aria-live="assertive" className="flex flex-col gap-1">
      <ErrorMessage
        error={
          formatStakeBookingErrorForUi(error, t) || t('stay_stake_check_failed')
        }
      />
      <Button
        onClick={onRetry}
        variant="secondary"
        size="small"
        isFullWidth={false}
        isEnabled={!isRetrying}
        isLoading={isRetrying}
        className="!normal-case tracking-normal min-h-[36px] text-sm"
      >
        {t('stay_stake_check_retry')}
      </Button>
    </div>
  );
}
