import Link from 'next/link';

import { FC, useEffect, useState } from 'react';

import { useTranslations } from 'next-intl';

import {
  DeployCTAState,
  DeployVillageResult,
  Village,
  VillageOnboardingStatus,
} from '../../types/village';
import {
  CLOSER_DEPLOY_DOMAIN,
  DeployVillageError,
  UpdateVillageInput,
  VillageAccessReason,
  VillageLifecycleAction,
  deployVillage,
  getDeployReadiness,
  getVillageDeployPhase,
  isValidVillageSubdomain,
  isVillageSlugFrozen,
  isVillageSubdomainTaken,
  normalizeVillageSubdomain,
  reactivateVillage,
  resetVillageDeploy,
  resolveFounderEmail,
  retireVillage,
  sanitizeVillageSubdomainInput,
  suggestVillageSubdomain,
  suspendVillage,
  updateVillage,
} from '../../utils/village.utils';
import Modal from '../Modal';
import { Spinner } from '../ui';
import {
  Eyebrow,
  Pill,
  VillageAccessPill,
  VillageStatusPill,
  btnPrimary,
  btnSmall,
  inputClass,
  labelClass,
} from './index';

export const getDeployCTAState = (village: Village): DeployCTAState => {
  const phase = getVillageDeployPhase(village.onboardingStatus);
  if (phase === 'live') {
    // Live but not procurement's = an admin typed the URLs by hand (TDF-style).
    return village.managed ? 'live' : 'unmanaged_live';
  }
  if (phase === 'listed' || phase === 'onboarding') {
    return getDeployReadiness(village).ready ? 'ready' : 'not_ready';
  }
  return phase;
};

export const formatDeployDate = (value?: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const EMAIL_SHAPE = /^\S+@\S+\.\S+$/;

export const requestedByName = (village: Village) => {
  const who = village.deployRequest?.requestedBy;
  if (!who) return null;
  if (typeof who === 'string') return who;
  return who.screenname || who.email || who._id || null;
};

const ExternalLink: FC<{ href: string; label: string; primary?: boolean }> = ({
  href,
  label,
  primary,
}) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    className={primary ? btnPrimary : btnSmall}
  >
    {label} ↗
  </a>
);

export const DeployCTA: FC<{
  village: Village;
  canDeploy?: boolean;
  /** Keeps a pressable deploy button wherever the API still accepts a deploy. */
  isAdmin?: boolean;
  /** Admin | team only: narrower than `canDeploy`. */
  canManageLifecycle?: boolean;
  accessReason?: VillageAccessReason | null;
  /** The status resolved against the owner's membership, when the page has it. */
  displayStatus?: VillageOnboardingStatus;
  /** `village` is absent when the response carried none; refetch instead. */
  onDeployed?: (village?: Village) => void;
  className?: string;
}> = ({
  village,
  canDeploy = false,
  isAdmin = false,
  canManageLifecycle = false,
  accessReason = null,
  displayStatus,
  onDeployed,
  className = '',
}) => {
  const t = useTranslations();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<DeployVillageError | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [lifecycleConfirm, setLifecycleConfirm] = useState<
    'suspend' | 'reactivate' | null
  >(null);
  const [isRetireModalOpen, setIsRetireModalOpen] = useState(false);
  const [retireSlugInput, setRetireSlugInput] = useState('');
  const [retireFieldError, setRetireFieldError] = useState<string | null>(null);
  const [isLifecycleSubmitting, setIsLifecycleSubmitting] = useState(false);
  const [lifecycleError, setLifecycleError] =
    useState<DeployVillageError | null>(null);
  const [lifecyclePending, setLifecyclePending] =
    useState<VillageLifecycleAction | null>(null);
  const [lifecycleWarning, setLifecycleWarning] = useState<string | null>(null);
  const [isResetConfirming, setIsResetConfirming] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState<DeployVillageError | null>(null);

  // The page reuses this element (no key), so a status change must clear the pending note here.
  useEffect(() => {
    setLifecyclePending(null);
    setLifecycleWarning(null);
  }, [village.onboardingStatus]);

  const slugFrozen = isVillageSlugFrozen(village);
  const [subdomain, setSubdomain] = useState(() =>
    suggestVillageSubdomain(village),
  );
  const [ownerEmail, setOwnerEmail] = useState(
    () => resolveFounderEmail(village) || '',
  );
  const [fieldError, setFieldError] = useState<string | null>(null);

  const state = getDeployCTAState(village);
  const readiness = getDeployReadiness(village);
  const requestedAt = formatDeployDate(village.deployRequest?.requestedAt);
  const requestedBy = requestedByName(village);
  const editPath = `/villages/${village.slug || village._id}/edit`;
  const canAct = canDeploy || isAdmin;
  // The API refuses a deploy of a managed village that is live or suspended; retired ones still redeploy.
  const canRedeploy = isAdmin && village.managed !== true;

  const handleDeploy = async () => {
    setError(null);
    setWarning(null);
    setFieldError(null);

    const slug = normalizeVillageSubdomain(subdomain);
    const email = ownerEmail.trim();
    if (!slugFrozen && !isValidVillageSubdomain(slug)) {
      setFieldError(t('villages_deploy_modal_error_invalid'));
      return;
    }
    if (email && !EMAIL_SHAPE.test(email)) {
      setFieldError(t('villages_deploy_review_email_invalid'));
      return;
    }

    try {
      setIsSubmitting(true);

      // The route reads slug and founder email off the village, so edits are saved first.
      const patch: UpdateVillageInput = {};
      if (!slugFrozen && slug !== village.slug) {
        if (await isVillageSubdomainTaken(slug, village._id)) {
          setFieldError(t('villages_deploy_modal_error_taken'));
          return;
        }
        patch.slug = slug;
      }
      if (email !== (resolveFounderEmail(village) || '')) {
        // Written where the route resolves first, so the reviewed address wins.
        if (village.projectManager?.email) {
          patch.projectManager = { ...village.projectManager, email };
        } else {
          patch.contact = { ...village.contact, email };
        }
      }
      if (Object.keys(patch).length > 0) {
        await updateVillage(village._id, patch);
      }

      const result = await deployVillage(village._id);
      setWarning(result.warning || null);
      onDeployed?.(result.village);
    } catch (err) {
      setError(
        err instanceof DeployVillageError
          ? err
          : new DeployVillageError(
              err instanceof Error ? err.message : t('villages_action_error'),
              0,
            ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const runLifecycleAction = async (
    action: VillageLifecycleAction,
    call: () => Promise<DeployVillageResult>,
  ) => {
    setLifecycleError(null);
    try {
      setIsLifecycleSubmitting(true);
      const result = await call();
      setLifecyclePending(action);
      setLifecycleWarning(result.warning || null);
      setLifecycleConfirm(null);
      setIsRetireModalOpen(false);
      setRetireSlugInput('');
      onDeployed?.(result.village);
    } catch (err) {
      setLifecycleError(
        err instanceof DeployVillageError
          ? err
          : new DeployVillageError(
              err instanceof Error ? err.message : t('villages_action_error'),
              0,
            ),
      );
    } finally {
      setIsLifecycleSubmitting(false);
    }
  };

  const handleSuspend = () =>
    runLifecycleAction('suspend', () => suspendVillage(village._id));
  const handleReactivate = () =>
    runLifecycleAction('reactivate', () => reactivateVillage(village._id));
  const handleRetireSubmit = () => {
    const slug = retireSlugInput.trim();
    if (slug !== village.slug) {
      setRetireFieldError(t('villages_lifecycle_retire_modal_error_mismatch'));
      return;
    }
    setRetireFieldError(null);
    void runLifecycleAction('retire', () => retireVillage(village._id, slug));
  };

  const lifecycleActionBlock = (
    action: 'suspend' | 'reactivate',
    ctaKey: string,
    confirmBodyKey: string,
    confirmCtaKey: string,
    onConfirm: () => void,
  ) => {
    if (lifecycleConfirm === action) {
      return (
        <div className="flex flex-col gap-2" key={action}>
          <p className="text-[13.5px] text-foreground/70 leading-relaxed">
            {t(confirmBodyKey)}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={btnSmall}
              disabled={isLifecycleSubmitting}
              onClick={onConfirm}
            >
              {isLifecycleSubmitting ? <Spinner /> : null}
              {t(confirmCtaKey)}
            </button>
            <button
              type="button"
              className={btnSmall}
              disabled={isLifecycleSubmitting}
              onClick={() => setLifecycleConfirm(null)}
            >
              {t('villages_lifecycle_cancel_cta')}
            </button>
          </div>
        </div>
      );
    }
    return (
      <button
        type="button"
        className={btnSmall}
        key={action}
        onClick={() => {
          setLifecycleError(null);
          setLifecycleConfirm(action);
        }}
      >
        {t(ctaKey)}
      </button>
    );
  };

  const retireTriggerButton = (
    <button
      type="button"
      className={btnSmall}
      onClick={() => {
        setLifecycleError(null);
        setRetireSlugInput('');
        setRetireFieldError(null);
        setIsRetireModalOpen(true);
      }}
    >
      {t('villages_lifecycle_retire_cta')}
    </button>
  );

  const lifecycleControls = (
    actions: Array<'suspend' | 'reactivate' | 'retire'>,
  ) => {
    if (!canManageLifecycle) return null;
    return (
      <div className="mt-5 pt-5 border-t border-accent-medium/60 flex flex-wrap gap-3">
        {actions.includes('suspend')
          ? lifecycleActionBlock(
              'suspend',
              'villages_lifecycle_suspend_cta',
              'villages_lifecycle_suspend_confirm_body',
              'villages_lifecycle_suspend_confirm_cta',
              handleSuspend,
            )
          : null}
        {actions.includes('reactivate')
          ? lifecycleActionBlock(
              'reactivate',
              'villages_lifecycle_reactivate_cta',
              'villages_lifecycle_reactivate_confirm_body',
              'villages_lifecycle_reactivate_confirm_cta',
              handleReactivate,
            )
          : null}
        {actions.includes('retire') ? retireTriggerButton : null}
      </div>
    );
  };

  const handleResetDeploy = async () => {
    setResetError(null);
    try {
      setIsResetting(true);
      const updated = await resetVillageDeploy(village._id);
      setIsResetConfirming(false);
      onDeployed?.(updated);
    } catch (err) {
      setResetError(
        err instanceof DeployVillageError
          ? err
          : new DeployVillageError(
              err instanceof Error ? err.message : t('villages_action_error'),
              0,
            ),
      );
    } finally {
      setIsResetting(false);
    }
  };

  // A managed village would be re-written by the reconciler, and the route 409s it.
  const canResetDeploy =
    isAdmin &&
    village.managed !== true &&
    (state === 'in_progress' || state === 'failed');

  const resetDeployBlock = canResetDeploy ? (
    <div className="mt-5 pt-5 border-t border-accent-medium/60">
      {isResetConfirming ? (
        <div className="flex flex-col gap-3">
          <p className="text-[13.5px] text-foreground/70 leading-relaxed">
            {t('villages_deploy_reset_confirm_body')}
          </p>
          {resetError ? (
            <p role="alert" className="text-[13px] text-error">
              {resetError.message || t('villages_deploy_error_generic')}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={btnSmall}
              disabled={isResetting}
              onClick={handleResetDeploy}
            >
              {isResetting ? <Spinner /> : null}
              {t('villages_deploy_reset_confirm_cta')}
            </button>
            <button
              type="button"
              className={btnSmall}
              disabled={isResetting}
              onClick={() => {
                setIsResetConfirming(false);
                setResetError(null);
              }}
            >
              {t('villages_deploy_reset_cancel_cta')}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 items-start">
          <p className="text-[12.5px] text-foreground/50 leading-relaxed">
            {t('villages_deploy_reset_hint')}
          </p>
          <button
            type="button"
            className={btnSmall}
            onClick={() => setIsResetConfirming(true)}
          >
            {t('villages_deploy_reset_cta')}
          </button>
        </div>
      )}
    </div>
  ) : null;

  // A bare 409 is the route's double-press guard; procurement's conflicts carry their own code.
  const isBareConflict =
    error?.status === 409 && (!error.code || error.code === 'CONFLICT');
  const errorCopy = error
    ? isBareConflict
      ? t('villages_deploy_error_conflict')
      : error.message || t('villages_deploy_error_generic')
    : null;

  const requestedNote = requestedAt ? (
    <p className="text-[12.5px] text-foreground/50 mt-3">
      {requestedBy
        ? t('villages_deploy_requested_by_at', {
            who: requestedBy,
            when: requestedAt,
          })
        : t('villages_deploy_requested_at', { when: requestedAt })}
    </p>
  ) : null;

  const missingEmailNote = (
    <p className="text-[13px] text-[#8A6314]">
      {t('villages_deploy_missing_email')}
    </p>
  );

  // Read-only viewers get the same caveat the review form shows actors.
  const readOnlyMissingEmailNote =
    !canAct && readiness.missingEmail ? (
      <div className="mt-3">{missingEmailNote}</div>
    ) : null;

  const deployButton = (label: string) =>
    canAct ? (
      <button
        type="button"
        className={btnPrimary}
        disabled={isSubmitting || (!slugFrozen && !subdomain.trim())}
        onClick={handleDeploy}
      >
        {isSubmitting ? <Spinner /> : null}
        {label}
      </button>
    ) : null;

  const reviewForm = (
    <div className="mt-5 flex flex-col gap-4 max-w-md">
      {!slugFrozen ? (
        <div className="flex flex-col gap-1.5">
          <label className={labelClass} htmlFor="deploy-review-subdomain">
            {t('villages_deploy_modal_slug_label')}
          </label>
          <div className="flex items-center gap-2">
            <input
              id="deploy-review-subdomain"
              className={inputClass}
              value={subdomain}
              onChange={(event) => {
                setSubdomain(sanitizeVillageSubdomainInput(event.target.value));
                setFieldError(null);
              }}
              placeholder={t('villages_deploy_modal_slug_placeholder')}
            />
            <span className="text-[14.5px] text-foreground/70 flex-none">
              .{CLOSER_DEPLOY_DOMAIN}
            </span>
          </div>
          <p className="text-[12.5px] text-foreground/50 font-mono">
            {t('villages_deploy_slug_will_be', {
              slug: normalizeVillageSubdomain(subdomain) || '—',
            })}
          </p>
        </div>
      ) : (
        <p className="text-[12.5px] text-foreground/50 font-mono">
          {t('villages_deploy_slug_will_be', { slug: village.slug || '' })}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <label className={labelClass} htmlFor="deploy-review-email">
          {t('villages_deploy_review_email_label')}
        </label>
        <input
          id="deploy-review-email"
          type="email"
          className={inputClass}
          value={ownerEmail}
          onChange={(event) => {
            setOwnerEmail(event.target.value);
            setFieldError(null);
          }}
          placeholder={t('villages_deploy_review_email_placeholder')}
        />
        {!ownerEmail.trim() ? missingEmailNote : null}
      </div>

      {fieldError ? (
        <p role="alert" className="text-[13px] text-error">
          {fieldError}
        </p>
      ) : null}
    </div>
  );

  return (
    <>
      <section
        className={`bg-background border border-accent-medium rounded-[22px] p-6 md:p-8 ${className}`}
        data-testid="deploy-cta"
        data-deploy-state={state}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <Eyebrow>{t('villages_deploy_eyebrow')}</Eyebrow>
          <span className="flex flex-wrap items-center gap-2">
            <VillageAccessPill reason={accessReason} />
            <VillageStatusPill
              status={displayStatus || village.onboardingStatus}
            />
          </span>
        </div>

        {state === 'not_ready' ? (
          <>
            <h2 className="font-serif text-2xl text-foreground leading-tight">
              {t('villages_deploy_not_ready_title')}
            </h2>
            <p className="text-[14.5px] text-foreground/70 mt-2 leading-relaxed">
              {t('villages_deploy_not_ready_body')}
            </p>
            {!canAct && readiness.missingSlug ? (
              <ul className="mt-4 flex flex-col gap-1.5 text-[13.5px] text-[#8A6314]">
                <li>· {t('villages_deploy_missing_slug')}</li>
              </ul>
            ) : null}
            {readOnlyMissingEmailNote}
            {canAct ? (
              <>
                {reviewForm}
                <div className="flex flex-wrap gap-3 mt-5">
                  {deployButton(t('villages_deploy_cta'))}
                  <Link href={editPath} className={btnSmall}>
                    {t('villages_edit_cta')}
                  </Link>
                </div>
              </>
            ) : null}
          </>
        ) : null}

        {state === 'ready' ? (
          <>
            <h2 className="font-serif text-2xl text-foreground leading-tight">
              {canDeploy
                ? t('villages_deploy_ready_title')
                : t('villages_deploy_ready_readonly_title')}
            </h2>
            <p className="text-[14.5px] text-foreground/70 mt-2 leading-relaxed">
              {canDeploy
                ? t('villages_deploy_ready_body')
                : t('villages_deploy_ready_readonly_body')}
            </p>
            {canAct ? (
              <>
                {reviewForm}
                <div className="flex flex-wrap gap-3 mt-5">
                  {deployButton(t('villages_deploy_cta'))}
                </div>
              </>
            ) : (
              <>
                <p className="text-[12.5px] text-foreground/50 mt-2 font-mono">
                  {t('villages_deploy_slug_will_be', {
                    slug: village.slug || '',
                  })}
                </p>
                {readOnlyMissingEmailNote}
              </>
            )}
          </>
        ) : null}

        {state === 'in_progress' ? (
          <>
            <div className="flex items-center gap-3">
              <Spinner />
              <h2 className="font-serif text-2xl text-foreground leading-tight">
                {t('villages_deploy_in_progress_title')}
              </h2>
            </div>
            <p className="text-[14.5px] text-foreground/70 mt-2 leading-relaxed">
              {t('villages_deploy_in_progress_body')}
            </p>
            {requestedNote}
            <div className="flex flex-wrap gap-3 mt-5">
              <button type="button" className={btnPrimary} disabled>
                {t('villages_deploy_cta')}
              </button>
            </div>
            {resetDeployBlock}
          </>
        ) : null}

        {state === 'live' || state === 'unmanaged_live' ? (
          <>
            <h2 className="font-serif text-2xl text-foreground leading-tight">
              {t('villages_deploy_live_title')}
            </h2>
            <p className="text-[14.5px] text-foreground/70 mt-2 leading-relaxed">
              {state === 'live'
                ? t('villages_deploy_live_body')
                : t('villages_deploy_unmanaged_hint')}
            </p>
            {village.deployedAt ? (
              <p className="text-[12.5px] text-foreground/50 mt-2">
                {t('villages_deploy_live_at', {
                  when: formatDeployDate(village.deployedAt) || '',
                })}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-3 mt-5">
              {village.appUrl ? (
                <ExternalLink
                  href={village.appUrl}
                  label={t('villages_deploy_open_app')}
                  primary
                />
              ) : null}
              {village.apiUrl ? (
                <ExternalLink
                  href={village.apiUrl}
                  label={t('villages_deploy_open_api')}
                />
              ) : null}
              {canRedeploy
                ? deployButton(t('villages_deploy_redeploy_cta'))
                : null}
            </div>
            {village.appUrl || village.apiUrl ? (
              <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12.5px] font-mono text-foreground/70 break-all">
                {village.appUrl ? (
                  <>
                    <dt className="text-foreground/50">app</dt>
                    <dd>{village.appUrl}</dd>
                  </>
                ) : null}
                {village.apiUrl ? (
                  <>
                    <dt className="text-foreground/50">api</dt>
                    <dd>{village.apiUrl}</dd>
                  </>
                ) : null}
              </dl>
            ) : null}
            {state === 'live' ? lifecycleControls(['suspend', 'retire']) : null}
          </>
        ) : null}

        {state === 'suspended' ? (
          <>
            <h2 className="font-serif text-2xl text-foreground leading-tight">
              {t('villages_deploy_suspended_title')}
            </h2>
            <p className="text-[14.5px] text-foreground/70 mt-2 leading-relaxed">
              {t('villages_deploy_suspended_body')}
            </p>
            {canRedeploy ? (
              <>
                <p className="text-[12.5px] text-foreground/50 mt-2 font-mono">
                  {t('villages_deploy_slug_will_be', {
                    slug: village.slug || '',
                  })}
                </p>
                <div className="flex flex-wrap gap-3 mt-5">
                  {deployButton(t('villages_deploy_redeploy_cta'))}
                </div>
              </>
            ) : null}
            {lifecycleControls(['reactivate', 'retire'])}
          </>
        ) : null}

        {state === 'retired' ? (
          <>
            <h2 className="font-serif text-2xl text-foreground leading-tight">
              {t('villages_deploy_retired_title')}
            </h2>
            <p className="text-[14.5px] text-foreground/70 mt-2 leading-relaxed">
              {t('villages_deploy_retired_body')}
            </p>
            {isAdmin ? (
              <div className="flex flex-wrap gap-3 mt-5">
                {deployButton(t('villages_deploy_redeploy_cta'))}
              </div>
            ) : null}
          </>
        ) : null}

        {state === 'failed' ? (
          <>
            <h2 className="font-serif text-2xl text-error leading-tight">
              {t('villages_deploy_failed_title')}
            </h2>
            <p className="text-[14.5px] text-foreground/70 mt-2 leading-relaxed">
              {t('villages_deploy_failed_body')}
            </p>
            {village.deployError ? (
              <pre className="mt-4 whitespace-pre-wrap break-words rounded-xl border border-error/30 bg-error/5 px-4 py-3 text-[12.5px] font-mono text-error">
                {village.deployError}
              </pre>
            ) : null}
            {requestedNote}
            {readOnlyMissingEmailNote}
            {canAct ? (
              <>
                {reviewForm}
                <div className="flex flex-wrap gap-3 mt-5">
                  {deployButton(t('villages_deploy_retry_cta'))}
                  <Link href={editPath} className={btnSmall}>
                    {t('villages_edit_cta')}
                  </Link>
                </div>
              </>
            ) : null}
            {resetDeployBlock}
          </>
        ) : null}

        {warning ? (
          <div
            role="status"
            className="mt-5 flex items-start gap-3 rounded-xl border border-[#F1DFB8] bg-[#FDF4E3] px-4 py-3"
          >
            <Pill tone="amber" className="flex-none">
              {t('villages_deploy_warning_label')}
            </Pill>
            <div className="text-[13.5px] text-[#8A6314] leading-relaxed">
              <p>{t('villages_deploy_warning_recorded')}</p>
              <p className="text-[11.5px] font-mono mt-1 opacity-80">
                {warning}
              </p>
            </div>
          </div>
        ) : null}

        {errorCopy ? (
          <div
            role="alert"
            className="mt-5 flex items-start gap-3 rounded-xl border border-error/30 bg-error/5 px-4 py-3"
          >
            <Pill tone="rose" className="flex-none">
              {error?.status ? `HTTP ${error.status}` : 'error'}
            </Pill>
            <div className="text-[13.5px] text-error leading-relaxed">
              <p>{errorCopy}</p>
              {error?.code ? (
                <p className="text-[11.5px] font-mono mt-1 opacity-70">
                  {error.code}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {lifecyclePending ? (
          <div
            role="status"
            className="mt-5 flex items-start gap-3 rounded-xl border border-[#F1DFB8] bg-[#FDF4E3] px-4 py-3"
          >
            <Pill tone="amber" className="flex-none">
              {t('villages_deploy_warning_label')}
            </Pill>
            <div className="text-[13.5px] text-[#8A6314] leading-relaxed">
              <p>{t(`villages_lifecycle_pending_${lifecyclePending}`)}</p>
              {lifecycleWarning ? (
                <p className="text-[11.5px] font-mono mt-1 opacity-80">
                  {lifecycleWarning}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {lifecycleError ? (
          <div
            role="alert"
            className="mt-5 flex items-start gap-3 rounded-xl border border-error/30 bg-error/5 px-4 py-3"
          >
            <Pill tone="rose" className="flex-none">
              {lifecycleError.status
                ? `HTTP ${lifecycleError.status}`
                : 'error'}
            </Pill>
            <div className="text-[13.5px] text-error leading-relaxed">
              <p>
                {lifecycleError.message || t('villages_deploy_error_generic')}
              </p>
              {lifecycleError.code ? (
                <p className="text-[11.5px] font-mono mt-1 opacity-70">
                  {lifecycleError.code}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {isRetireModalOpen ? (
        <Modal closeModal={() => setIsRetireModalOpen(false)}>
          <h2 className="font-serif text-xl text-foreground leading-tight">
            {t('villages_lifecycle_retire_modal_title')}
          </h2>
          <p className="text-[14.5px] text-foreground/70 mt-2 leading-relaxed">
            {t('villages_lifecycle_retire_modal_body')}
          </p>
          <div className="flex flex-col gap-1.5 mt-4">
            <label className={labelClass} htmlFor="retire-confirm-slug">
              {t('villages_lifecycle_retire_modal_slug_label')}
            </label>
            <input
              id="retire-confirm-slug"
              className={inputClass}
              value={retireSlugInput}
              onChange={(event) => {
                setRetireSlugInput(event.target.value);
                setRetireFieldError(null);
              }}
              placeholder={
                village.slug ||
                t('villages_lifecycle_retire_modal_slug_placeholder')
              }
            />
          </div>
          {retireFieldError ? (
            <p role="alert" className="text-[13px] text-error mt-2">
              {retireFieldError}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3 mt-5">
            <button
              type="button"
              className={btnPrimary}
              disabled={isLifecycleSubmitting}
              onClick={handleRetireSubmit}
            >
              {isLifecycleSubmitting ? <Spinner /> : null}
              {t('villages_lifecycle_retire_modal_cta')}
            </button>
            <button
              type="button"
              className={btnSmall}
              disabled={isLifecycleSubmitting}
              onClick={() => setIsRetireModalOpen(false)}
            >
              {t('villages_lifecycle_cancel_cta')}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
};

export default DeployCTA;
