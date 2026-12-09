import Head from 'next/head';
import { useRouter } from 'next/router';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import AdminLayout from '../../../components/Dashboard/AdminLayout';
import {
  CitizenFunnelApplicationRow,
  CitizenFunnelCitizenRow,
  CitizenFunnelConfigPanel,
  CitizenFunnelRecommendedRow,
  CitizenFunnelStrip,
} from '../../../components/Dashboard/CitizenFunnel/CitizenFunnelRows';
import DashboardPageHeader from '../../../components/Dashboard/DashboardPageHeader';
import Pagination from '../../../components/Pagination';
import { Spinner, TabNav, TabNavItem } from '../../../components/ui';

import dayjs from 'dayjs';
import { useTranslations } from 'next-intl';

import PageNotAllowed from '../../401';
import { MAX_USERS_TO_FETCH } from '../../../constants';
import { useAuth } from '../../../contexts/auth';
import { useConfig } from '../../../hooks/useConfig';
import useRBAC from '../../../hooks/useRBAC';
import { CitizenshipConfig, GeneralConfig } from '../../../types';
import {
  CitizenApplicationStage,
  CitizenFunnelTab,
  CitizenFunnelUserSignals,
  CitizenHealthFilter,
  CitizenRecommendedScore,
} from '../../../types/citizenFunnel';
import { fetchCitizenNights } from '../../../utils/bookings';
import { getCachedConfig } from '../../../utils/cachedConfig.helpers';
import {
  CITIZEN_FUNNEL_LIST_LIMIT,
  citizenFunnelTabPath,
  computeMinVouches,
  countVotesForUserInWindow,
  evaluateCitizenAtRisk,
  resolveCitizenFunnelTab,
  resolveCitizenshipFunnelConfig,
  scoreCitizenRecommendation,
  sortRecommendedByScore,
} from '../../../utils/citizenFunnel.helpers';
import {
  CitizenFunnelInput,
  fetchCitizenFunnel,
} from '../../../utils/citizenship';
import { isFeatureEnvEnabled } from '../../../utils/featureRegistry';
import {
  formatPageTitle,
  resolvePlatformName,
} from '../../../utils/platformName';
import { fetchProposals } from '../../../utils/proposals';
import PageNotFound from '../../not-found';

type FunnelRow = Awaited<ReturnType<typeof fetchCitizenFunnel>>['rows'][number];

type EnrichedCitizenRow = {
  signals: CitizenFunnelUserSignals;
  evaluation: ReturnType<typeof evaluateCitizenAtRisk>;
};

type RecommendedRow = {
  signals: CitizenFunnelUserSignals;
  recommendation: CitizenRecommendedScore;
};

const toSignals = (
  row: FunnelRow,
  extras: Partial<CitizenFunnelUserSignals> = {},
): CitizenFunnelUserSignals => ({
  nightsInMaintenanceWindow: null,
  votesInPrimaryWindow: null,
  votesInAltWindow: null,
  ...row,
  ...extras,
});

const CitizensFunnelPage = () => {
  const t = useTranslations();
  const router = useRouter();
  const { user } = useAuth();
  const { hasAccess } = useRBAC();

  const defaultConfig = useConfig();
  /**
   * `getCachedConfig` rebuilds the merged config object on every call, so
   * reading it straight into render hands every `useMemo`/`useCallback` below a
   * fresh dependency each pass — which had `load()` re-running (and re-fetching)
   * on every render. The config is a build-time snapshot; read it once.
   */
  const generalConfig = useMemo(
    () => getCachedConfig('general') as GeneralConfig | null,
    [],
  );
  const citizenshipConfig = useMemo(
    () => getCachedConfig('citizenship') as CitizenshipConfig | null,
    [],
  );

  const platformName = resolvePlatformName(generalConfig, defaultConfig);
  const isCitizenshipEnabled =
    (defaultConfig?.citizenship?.enabled === true ||
      citizenshipConfig?.enabled === true) &&
    isFeatureEnvEnabled('citizenship');

  const tab = resolveCitizenFunnelTab(router.query.tab);
  const [stageFilter, setStageFilter] =
    useState<CitizenApplicationStage | null>(null);
  const [healthFilter, setHealthFilter] = useState<CitizenHealthFilter>('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [stageCounts, setStageCounts] = useState<
    Partial<Record<CitizenApplicationStage, number>>
  >({});
  const [applicationRows, setApplicationRows] = useState<
    CitizenFunnelUserSignals[]
  >([]);
  const [citizenRows, setCitizenRows] = useState<EnrichedCitizenRow[]>([]);
  const [recommendedRows, setRecommendedRows] = useState<RecommendedRow[]>([]);
  const [citizenTotal, setCitizenTotal] = useState(0);
  const baseFunnelConfig = useMemo(
    () => resolveCitizenshipFunnelConfig(citizenshipConfig),
    [citizenshipConfig],
  );
  const funnelConfig = useMemo(
    () => ({
      ...baseFunnelConfig,
      minVouches: computeMinVouches(citizenTotal),
    }),
    [baseFunnelConfig, citizenTotal],
  );
  const loadGenerationRef = useRef(0);
  const [prevTab, setPrevTab] = useState(tab);
  if (tab !== prevTab) {
    setPrevTab(tab);
    setPage(1);
    setHealthFilter('all');
    if (tab !== 'applications') setStageFilter(null);
  }

  const hasAccessToFunnel = hasAccess('CitizenFunnel') && isCitizenshipEnabled;
  const isAdmin = Boolean(user?.roles?.includes('admin'));

  // Applications page and filter on the server; the citizens tab pages its full list here.
  const applicationsPage = tab === 'applications' ? page : 1;
  const applicationsStage = tab === 'applications' ? stageFilter : null;

  const loadProposals = useCallback(async () => {
    try {
      const rows = await fetchProposals(200);
      return Array.isArray(rows) ? rows : null;
    } catch {
      return null;
    }
  }, []);

  /**
   * Nights in the maintenance window for every citizen in a handful of
   * requests. This used to be one `/sum/booking/duration` per citizen — up to
   * `MAX_USERS_TO_FETCH` requests per page load — with a `/stays/nights`
   * fallback that silently answered with the *lifetime* total, because that
   * endpoint takes no date range.
   *
   * Returns `null` when no booking is visible at all: a caller without
   * space-host rights only ever sees their own stays, and reporting everyone as
   * zero nights would flag the whole village as at risk.
   */
  const loadNightsByUser = useCallback(
    async (
      userIds: string[],
      windowYears: number,
    ): Promise<Record<string, number> | null> => {
      if (userIds.length === 0) return {};
      const windowStart = dayjs().subtract(windowYears, 'year').toDate();
      return fetchCitizenNights(userIds, windowStart);
    },
    [],
  );

  const load = useCallback(async () => {
    const generation = ++loadGenerationRef.current;
    const isCurrent = () => generation === loadGenerationRef.current;

    setLoading(true);
    setHasError(false);
    // A failure after the funnel answered keeps its strip and headcount.
    let stripLoaded = false;
    try {
      // The stage strip sits above every tab, so every tab's read carries its counts.
      const thresholds = {
        minStayDuration: baseFunnelConfig.minStayDuration,
        tokensRequired: baseFunnelConfig.tokensRequired,
      };
      const input: CitizenFunnelInput =
        tab === 'citizens'
          ? { tab, ...thresholds, limit: MAX_USERS_TO_FETCH }
          : tab === 'recommended'
            ? {
                tab,
                ...thresholds,
                minNights: baseFunnelConfig.funnelRecommendedMinNights,
                limit: Math.max(
                  baseFunnelConfig.funnelRecommendedLimit,
                  CITIZEN_FUNNEL_LIST_LIMIT,
                ),
              }
            : {
                tab: 'applications',
                ...thresholds,
                ...(applicationsStage && { stage: applicationsStage }),
                page: applicationsPage,
                // Config shows only the strip.
                limit: tab === 'config' ? 1 : CITIZEN_FUNNEL_LIST_LIMIT,
              };
      const [funnel, proposals] = await Promise.all([
        fetchCitizenFunnel(input),
        tab === 'citizens' ? loadProposals() : null,
      ]);
      if (!isCurrent()) return;
      setStageCounts(funnel.stages);
      setCitizenTotal(funnel.citizens);
      stripLoaded = true;
      setApplicationRows([]);
      setCitizenRows([]);
      setRecommendedRows([]);

      if (tab === 'applications' || tab === 'config') {
        const minVouchesNeeded = computeMinVouches(funnel.citizens);
        setApplicationRows(
          funnel.rows.map((row) => toSignals(row, { minVouchesNeeded })),
        );
        return;
      }

      if (tab === 'citizens') {
        const nightsByUser = await loadNightsByUser(
          funnel.rows.map((row) => row.userId),
          baseFunnelConfig.maintenanceNightsWindowYears,
        );
        if (!isCurrent()) return;
        setCitizenRows(
          funnel.rows.map((row) => {
            const signals = toSignals(row, {
              nightsInMaintenanceWindow: nightsByUser
                ? (nightsByUser[row.userId] ?? 0)
                : null,
              votesInPrimaryWindow: countVotesForUserInWindow(
                proposals,
                row.userId,
                baseFunnelConfig.maintenanceVoteWindowYears,
              ),
              votesInAltWindow: countVotesForUserInWindow(
                proposals,
                row.userId,
                baseFunnelConfig.maintenanceAltVoteWindowYears,
              ),
            });
            return {
              signals,
              evaluation: evaluateCitizenAtRisk(signals, baseFunnelConfig),
            };
          }),
        );
        return;
      }

      const scored = sortRecommendedByScore(
        funnel.rows.map((row) => {
          const signals = toSignals(row);
          const recommendation = scoreCitizenRecommendation(
            signals.totalNights ?? 0,
            signals.tokenBalance + signals.financedTokens,
            baseFunnelConfig.minStayDuration,
            baseFunnelConfig.tokensRequired,
            baseFunnelConfig.recommendedNightsWeight,
            baseFunnelConfig.recommendedTokensWeight,
          );
          return { signals, recommendation, ...recommendation };
        }),
      ).slice(0, baseFunnelConfig.funnelRecommendedLimit);
      setRecommendedRows(
        scored.map(({ signals, recommendation }) => ({
          signals,
          recommendation,
        })),
      );
    } catch {
      if (!isCurrent()) return;
      setHasError(true);
      if (!stripLoaded) {
        setStageCounts({});
        setCitizenTotal(0);
      }
      setApplicationRows([]);
      setCitizenRows([]);
      setRecommendedRows([]);
    } finally {
      if (isCurrent()) {
        setLoading(false);
      }
    }
  }, [
    applicationsPage,
    applicationsStage,
    baseFunnelConfig,
    loadNightsByUser,
    loadProposals,
    tab,
  ]);

  useEffect(() => {
    if (user && hasAccessToFunnel) load();
  }, [hasAccessToFunnel, load, user?._id]);

  const filteredCitizens = useMemo(() => {
    if (healthFilter === 'all') return citizenRows;
    return citizenRows.filter((row) => row.evaluation.isAtRisk);
  }, [citizenRows, healthFilter]);

  const applicationsTotal = stageFilter
    ? stageCounts[stageFilter] || 0
    : Object.values(stageCounts).reduce((sum, count) => sum + count, 0);

  /** Only the two paged tabs have a list to page through. */
  const listTotal =
    tab === 'citizens'
      ? filteredCitizens.length
      : tab === 'applications'
        ? applicationsTotal
        : 0;
  const pageStart = (page - 1) * CITIZEN_FUNNEL_LIST_LIMIT;

  const visibleCitizens = useMemo(
    () =>
      filteredCitizens.slice(pageStart, pageStart + CITIZEN_FUNNEL_LIST_LIMIT),
    [filteredCitizens, pageStart],
  );

  const riskCount = citizenRows.filter((r) => r.evaluation.isAtRisk).length;
  const readyCount = stageCounts.ready || 0;

  // Link-driven: each tab is its own route, so TabNav renders them as
  // navigation rather than as a tab list.
  const hubTabs: TabNavItem<CitizenFunnelTab>[] = [
    {
      id: 'applications',
      label: t('citizen_funnel_tab_applications'),
      href: citizenFunnelTabPath('applications'),
      badge: readyCount,
    },
    {
      id: 'citizens',
      label: t('citizen_funnel_tab_citizens'),
      href: citizenFunnelTabPath('citizens'),
    },
    {
      id: 'recommended',
      label: t('citizen_funnel_tab_recommended'),
      href: citizenFunnelTabPath('recommended'),
    },
    {
      id: 'config',
      label: t('citizen_funnel_tab_config'),
      href: citizenFunnelTabPath('config'),
    },
  ];

  const handleStripPick = (key: CitizenApplicationStage | 'citizen') => {
    if (key === 'citizen') {
      router.push(citizenFunnelTabPath('citizens'));
      setStageFilter(null);
      return;
    }
    if (tab !== 'applications') {
      router.push(citizenFunnelTabPath('applications'));
    }
    setPage(1);
    setStageFilter((prev) => (prev === key ? null : key));
  };

  if (!isCitizenshipEnabled) {
    return <PageNotFound />;
  }

  if (!user || !hasAccessToFunnel) {
    return <PageNotAllowed />;
  }

  return (
    <>
      <Head>
        <title>
          {formatPageTitle(t('citizen_funnel_title'), platformName)}
        </title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <AdminLayout>
        <div className="flex flex-col gap-6 px-4 sm:px-0">
          <DashboardPageHeader
            title={t('citizen_funnel_title')}
            subtitle={t('citizen_funnel_subtitle')}
          />

          <CitizenFunnelStrip
            counts={stageCounts as Record<CitizenApplicationStage, number>}
            active={tab === 'citizens' ? 'citizen' : stageFilter}
            onPick={handleStripPick}
            citizenCount={citizenTotal}
          />

          <TabNav
            items={hubTabs}
            active={tab}
            label={t('citizen_funnel_tabs_label')}
          />

          {tab === 'citizens' && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div
                className="flex gap-2 flex-wrap"
                role="group"
                aria-label={t('citizen_funnel_filter_label')}
              >
                {(
                  [
                    [
                      'all',
                      t('citizen_funnel_filter_all_count', {
                        count: citizenRows.length,
                      }),
                    ],
                    [
                      'at-risk',
                      t('citizen_funnel_filter_at_risk_count', {
                        count: riskCount,
                      }),
                    ],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={healthFilter === id}
                    onClick={() => {
                      setHealthFilter(id);
                      setPage(1);
                    }}
                    className={`rounded-full px-4 py-2 text-sm border focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      healthFilter === id
                        ? 'bg-foreground text-background border-foreground'
                        : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-sm text-gray-500 m-0">
                {t('citizen_funnel_presence_requirement', {
                  nights: funnelConfig.maintenanceMinNights,
                  months: funnelConfig.maintenanceNightsWindowYears * 12,
                })}
              </p>
            </div>
          )}

          {tab === 'recommended' && (
            <div className="px-4 py-3 bg-accent-light rounded-md">
              <p className="text-sm text-accent m-0">
                {t('citizen_funnel_recommended_blurb', {
                  nightsWeight: Math.round(
                    funnelConfig.recommendedNightsWeight * 100,
                  ),
                  tokensWeight: Math.round(
                    funnelConfig.recommendedTokensWeight * 100,
                  ),
                  nights: funnelConfig.funnelRecommendedMinNights,
                })}
              </p>
            </div>
          )}

          {hasError && (
            <p className="text-sm text-red-600" role="alert">
              {t('citizen_funnel_error_load')}
            </p>
          )}

          {tab === 'config' ? (
            <CitizenFunnelConfigPanel config={funnelConfig} isAdmin={isAdmin} />
          ) : loading ? (
            <div className="flex justify-center py-16" aria-busy="true">
              <Spinner />
              <span className="sr-only">{t('citizen_funnel_loading')}</span>
            </div>
          ) : tab === 'applications' ? (
            applicationRows.length === 0 ? (
              <p className="text-sm text-gray-600 py-8">
                {stageFilter
                  ? t('citizen_funnel_empty_stage')
                  : t('citizen_funnel_empty_applications')}
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4 items-start">
                {applicationRows.map((signals) => (
                  <CitizenFunnelApplicationRow
                    key={signals.userId}
                    signals={signals}
                    config={funnelConfig}
                  />
                ))}
              </div>
            )
          ) : tab === 'citizens' ? (
            visibleCitizens.length === 0 ? (
              <p className="text-sm text-gray-600 py-8">
                {t('citizen_funnel_empty_citizens')}
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4 items-start">
                {visibleCitizens.map(({ signals, evaluation }) => (
                  <CitizenFunnelCitizenRow
                    key={signals.userId}
                    signals={signals}
                    evaluation={evaluation}
                    config={funnelConfig}
                  />
                ))}
              </div>
            )
          ) : recommendedRows.length === 0 ? (
            <p className="text-sm text-gray-600 py-8">
              {t('citizen_funnel_empty_recommended')}
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4 items-start">
              {recommendedRows.map(({ signals, recommendation }, index) => (
                <CitizenFunnelRecommendedRow
                  key={signals.userId}
                  signals={signals}
                  recommendation={recommendation}
                  rank={index + 1}
                />
              ))}
            </div>
          )}

          {!loading && listTotal > CITIZEN_FUNNEL_LIST_LIMIT && (
            <Pagination
              loadPage={(nextPage: number) => setPage(nextPage)}
              page={page}
              limit={CITIZEN_FUNNEL_LIST_LIMIT}
              total={listTotal}
            />
          )}
        </div>
      </AdminLayout>
    </>
  );
};

export default CitizensFunnelPage;
