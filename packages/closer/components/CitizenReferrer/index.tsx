import Image from 'next/image';

import { type ReactElement, useEffect, useState } from 'react';

import { useTranslations } from 'next-intl';

import { useAuth } from '../../contexts/auth';
import { usePlatform } from '../../contexts/platform';
import { cdn } from '../../utils/cdn';
import { fetchUser, patchMe } from '../../utils/users';
import Autocomplete from '../Autocomplete';
import UserAvatarPlaceholder from '../UserAvatarPlaceholder';
import { ErrorMessage } from '../ui';

interface Referrer {
  screenname?: string;
  photo?: string;
}

const CitizenReferrer = () => {
  const t = useTranslations();
  const { user, refetchUser } = useAuth();
  const { platform } = usePlatform();

  const [saveError, setSaveError] = useState<unknown>(null);
  const [pickedReferrer, setPickedReferrer] = useState<Referrer | null>(null);
  const [isChanging, setIsChanging] = useState(false);
  const [existingReferrer, setExistingReferrer] = useState<Referrer | null>(
    null,
  );

  useEffect(() => {
    if (!user?.referredBy) {
      setExistingReferrer(null);
      return;
    }
    (async () => {
      try {
        const referrer = await fetchUser(user.referredBy as string);
        setExistingReferrer(
          referrer?.screenname
            ? { screenname: referrer.screenname, photo: referrer.photo }
            : null,
        );
      } catch {
        // A dangling referredBy id just means there is no name to show.
        setExistingReferrer(null);
      }
    })();
  }, [user?.referredBy]);

  const saveReferrer = async (referrer: Referrer & { _id: string }) => {
    setSaveError(null);
    try {
      await patchMe(platform, user?._id || '', { referredBy: referrer._id });
      await refetchUser();
      setPickedReferrer(referrer);
      setIsChanging(false);
    } catch (error) {
      setSaveError(error);
    }
  };

  // The same referrer pill the signup page shows for a referral link.
  const renderReferrerPill = (referrer: Referrer, action?: ReactElement) => (
    <div className="flex items-center gap-2 rounded-full bg-accent-light px-4 py-2 text-sm w-fit">
      {referrer.photo ? (
        <Image
          src={`${cdn}${referrer.photo}-profile-sm.jpg`}
          alt=""
          width={24}
          height={24}
          className="rounded-full"
        />
      ) : (
        <UserAvatarPlaceholder size="sm" />
      )}
      <span className="text-gray-600">{t('signup_form_referrer')}</span>
      <span className="font-bold">{referrer.screenname}</span>
      {action}
    </div>
  );

  // A referrer set before this visit (e.g. a referral signup link) is not asked again.
  if (user?.referredBy && !pickedReferrer) {
    return existingReferrer ? renderReferrerPill(existingReferrer) : null;
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="referredBy" className="block text-sm font-bold">
        {t('subscriptions_citizen_referred_by_label')}
      </label>
      <p className="text-sm text-gray-500">
        {t('subscriptions_citizen_referred_by_hint')}
      </p>
      {pickedReferrer && !isChanging ? (
        renderReferrerPill(
          pickedReferrer,
          <button
            type="button"
            className="text-accent underline"
            onClick={() => setIsChanging(true)}
          >
            {t('subscriptions_citizen_referred_by_change')}
          </button>,
        )
      ) : (
        <Autocomplete
          placeholder={t('subscriptions_citizen_referred_by_placeholder')}
          value={user ? [{ _id: user._id }] : []}
          onChange={(_list, option) => {
            if (option && option._id !== user?._id) {
              void saveReferrer(option);
            }
          }}
        />
      )}
      {saveError ? <ErrorMessage error={saveError} /> : null}
    </div>
  );
};

export default CitizenReferrer;
