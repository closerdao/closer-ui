import Head from 'next/head';
import Link from 'next/link';

import { useEffect, useMemo, useState } from 'react';

import VillageCard from '../../components/VillageCard';
import {
  EmptyState,
  Eyebrow,
  PageShell,
  btnPrimary,
  btnSecondary,
  btnSmall,
  inputClass,
} from '../../components/VillageUI';
import { Spinner } from '../../components/ui';

import { useTranslations } from 'next-intl';

import {
  AMBASSADOR_ROLE,
  VILLAGE_DEPLOY_FILTERS,
  VILLAGE_DEPLOY_STATUS_VIEWER_ROLES,
} from '../../constants/village.constants';
import { useAuth } from '../../contexts/auth';
import { Village, VillageDeployFilter } from '../../types/village';
import {
  countVillagesByDeployFilter,
  fetchVillages,
  filterVillagesByDeployStatus,
  isVillageDeployed,
} from '../../utils/village.utils';

const DEPLOY_ERROR_PREVIEW_LENGTH = 140;

const filterPillClass = (isActive: boolean) =>
  `inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
    isActive
      ? 'bg-foreground text-accent border-foreground'
      : 'bg-background text-foreground/70 border-accent-medium hover:border-accent'
  }`;

const VillagesPage = () => {
  const t = useTranslations();
  const { user, isAuthenticated } = useAuth();
  const [villages, setVillages] = useState<Village[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [deployFilter, setDeployFilter] = useState<VillageDeployFilter>('all');

  const canAddVillage =
    isAuthenticated &&
    (Boolean(user?.affiliate) ||
      user?.roles?.includes(AMBASSADOR_ROLE) ||
      user?.roles?.includes('admin'));
  const canSeeDeployStatus =
    isAuthenticated &&
    Boolean(
      user?.roles?.some((role) =>
        (VILLAGE_DEPLOY_STATUS_VIEWER_ROLES as readonly string[]).includes(
          role,
        ),
      ),
    );

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const results = await fetchVillages({ limit: 100 });
      if (!cancelled) {
        setVillages(results);
        setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const searched = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return villages;
    return villages.filter((village) =>
      [village.name, village.country, ...(village.tags || [])]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(needle)),
    );
  }, [villages, query]);

  const deployCounts = useMemo(
    () => countVillagesByDeployFilter(searched),
    [searched],
  );

  const filtered = useMemo(
    () =>
      canSeeDeployStatus
        ? filterVillagesByDeployStatus(searched, deployFilter)
        : searched,
    [searched, deployFilter, canSeeDeployStatus],
  );

  const isNarrowed = Boolean(query) || deployFilter !== 'all';

  const deployFooter = (village: Village) => {
    if (!canSeeDeployStatus) return null;
    const error = village.deployError?.trim();
    const links = isVillageDeployed(village)
      ? [
          { href: village.appUrl, label: t('villages_deploy_open_app') },
          { href: village.apiUrl, label: t('villages_deploy_open_api') },
        ].filter((link): link is { href: string; label: string } =>
          Boolean(link.href),
        )
      : [];
    if (!error && links.length === 0) return null;
    return (
      <div className="flex flex-col gap-2 px-1">
        {error ? (
          <p
            className="text-[12.5px] font-mono text-error break-words"
            title={error}
            data-testid="village-deploy-error"
          >
            {error.length > DEPLOY_ERROR_PREVIEW_LENGTH
              ? `${error.slice(0, DEPLOY_ERROR_PREVIEW_LENGTH)}…`
              : error}
          </p>
        ) : null}
        {links.length ? (
          <div className="flex flex-wrap gap-2">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className={btnSmall}
              >
                {link.label} ↗
              </a>
            ))}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <>
      <Head>
        <title>{t('villages_page_title')}</title>
      </Head>

      <PageShell width="wide">
        <header className="max-w-2xl">
          <Eyebrow>{t('villages_page_eyebrow')}</Eyebrow>
          <h1 className="font-serif text-4xl md:text-5xl leading-[1.08] mt-3">
            {t('villages_page_headline')}{' '}
            <em className="italic text-accent-text">
              {t('villages_page_accent')}
            </em>
          </h1>
          <p className="text-[17px] text-foreground/70 mt-4 leading-relaxed">
            {t('villages_page_intro')}
          </p>
        </header>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mt-9 mb-10">
          <label className="flex-1 max-w-sm">
            <span className="sr-only">{t('villages_search_label')}</span>
            <input
              className={inputClass}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('villages_search_placeholder')}
            />
          </label>
          <div className="flex flex-wrap gap-3 sm:ml-auto">
            <Link href="/map" className={btnSecondary}>
              {t('villages_view_map')}
            </Link>
            <Link
              href={canAddVillage ? '/villages/create' : '/ambassadors'}
              className={btnPrimary}
            >
              {canAddVillage
                ? t('villages_add_cta')
                : t('map_become_ambassador_cta')}
            </Link>
          </div>
        </div>

        {canSeeDeployStatus && !isLoading ? (
          <div
            role="group"
            aria-label={t('villages_status_filter_label')}
            className="flex flex-wrap gap-2 -mt-4 mb-8"
          >
            {VILLAGE_DEPLOY_FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                aria-pressed={deployFilter === filter}
                className={filterPillClass(deployFilter === filter)}
                onClick={() => setDeployFilter(filter)}
              >
                {filter === 'all'
                  ? t('villages_status_filter_all')
                  : t(`village_status_${filter}`)}
                <span className="opacity-70">{deployCounts[filter]}</span>
              </button>
            ))}
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Spinner />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title={
              isNarrowed ? t('villages_no_results') : t('villages_empty_title')
            }
            description={
              isNarrowed ? t('villages_no_results_body') : t('villages_empty')
            }
            action={{ href: '/map', label: t('villages_view_map') }}
          />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filtered.map((village) => (
                <VillageCard
                  key={village._id}
                  village={village}
                  showStatus={canSeeDeployStatus && !isVillageDeployed(village)}
                  footer={deployFooter(village)}
                />
              ))}
            </div>
            <p className="text-[13.5px] text-foreground/70 mt-8">
              {t('map_result_count', { count: filtered.length })}
            </p>
          </>
        )}
      </PageShell>
    </>
  );
};

export default VillagesPage;
