import {
  countVotesForUserInWindow,
  deriveApplicationStage,
  evaluateCitizenAtRisk,
  evaluateCitizenVoting,
  isFoundingCitizen,
  resolveCitizenshipFunnelConfig,
  scoreCitizenRecommendation,
  sortRecommendedByScore,
} from '../citizenFunnel.helpers';

describe('citizenFunnel.helpers', () => {
  const config = resolveCitizenshipFunnelConfig(
    {
      enabled: true,
      isSpaceHostVouchRequired: true,
      minVouches: 3,
      minVouchingStayDuration: 14,
      tokensRequired: 30,
    },
    30,
  );

  describe('isFoundingCitizen', () => {
    it('uses citizenship date before cutoff', () => {
      expect(
        isFoundingCitizen(
          { citizenshipDate: '2024-12-18', created: '2025-01-01' },
          '2024-12-18',
        ),
      ).toBe(true);
      expect(
        isFoundingCitizen(
          { citizenshipDate: '2024-12-19', created: '2020-01-01' },
          '2024-12-18',
        ),
      ).toBe(false);
    });
  });

  describe('evaluateCitizenVoting', () => {
    it('passes when either DIP19 vote rule is met', () => {
      expect(evaluateCitizenVoting(1, 0, config)).toBe(true);
      expect(evaluateCitizenVoting(0, 3, config)).toBe(true);
      expect(evaluateCitizenVoting(0, 2, config)).toBe(false);
      expect(evaluateCitizenVoting(null, null, config)).toBe(null);
    });
  });

  describe('evaluateCitizenAtRisk', () => {
    const baseSignals = {
      userId: 'u1',
      citizenshipTokensToFinance: null,
      citizenshipTotalToPayInFiat: null,
      tokenBalance: 30,
      presenceBalance: 0,
      sweatBalance: 0,
      kycPassed: true,
      financedTokens: 0,
      hasDelinquentFinancePlan: false,
      totalNights: 40,
      nightsInMaintenanceWindow: 28,
      vouchCount: 0,
      votesInPrimaryWindow: 1,
      votesInAltWindow: 1,
      created: '2025-01-01',
    };

    it('is healthy when all DIP19 rules pass', () => {
      const result = evaluateCitizenAtRisk(baseSignals, config);
      expect(result.isAtRisk).toBe(false);
      expect(result.presenceStatus).toBe('met');
      expect(result.reasons).toEqual([]);
    });

    it('flags presence, tokens, finance, and voting independently', () => {
      const result = evaluateCitizenAtRisk(
        {
          ...baseSignals,
          tokenBalance: 10,
          nightsInMaintenanceWindow: 10,
          hasDelinquentFinancePlan: true,
          votesInPrimaryWindow: 0,
          votesInAltWindow: 0,
        },
        config,
      );
      expect(result.isAtRisk).toBe(true);
      expect(result.presenceStatus).toBe('risk');
      expect(result.reasons).toEqual(
        expect.arrayContaining(['presence', 'tokens', 'finance', 'voting']),
      );
    });

    it('does not treat lifetime nights as window presence', () => {
      const result = evaluateCitizenAtRisk(
        {
          ...baseSignals,
          totalNights: 100,
          nightsInMaintenanceWindow: null,
        },
        config,
      );
      expect(result.meetsPresence).toBe(null);
      expect(result.presenceStatus).not.toBe('met');
      expect(result.reasons).not.toContain('presence');
    });

    it('exempts founding citizens from the token floor', () => {
      const result = evaluateCitizenAtRisk(
        {
          ...baseSignals,
          tokenBalance: 5,
          citizenshipDate: '2024-01-01',
        },
        config,
      );
      expect(result.isFoundingCitizen).toBe(true);
      expect(result.meetsTokens).toBe(true);
      expect(result.reasons).not.toContain('tokens');
    });
  });

  describe('deriveApplicationStage', () => {
    it('walks applied → presence → tokens → vouching → ready', () => {
      const base = {
        userId: 'u1',
        citizenshipTokensToFinance: null,
        citizenshipTotalToPayInFiat: null,
        tokenBalance: 0,
        presenceBalance: 0,
        sweatBalance: 0,
        kycPassed: true,
        financedTokens: 0,
        hasDelinquentFinancePlan: false,
        totalNights: 0,
        nightsInMaintenanceWindow: null,
        vouchCount: 0,
        votesInPrimaryWindow: null,
        votesInAltWindow: null,
      };
      expect(deriveApplicationStage(base, config)).toBe('applied');
      expect(deriveApplicationStage({ ...base, totalNights: 5 }, config)).toBe(
        'presence',
      );
      expect(
        deriveApplicationStage(
          { ...base, totalNights: 14, tokenBalance: 10 },
          config,
        ),
      ).toBe('tokens');
      expect(
        deriveApplicationStage(
          { ...base, totalNights: 14, tokenBalance: 30, vouchCount: 1 },
          config,
        ),
      ).toBe('vouching');
      expect(
        deriveApplicationStage(
          { ...base, totalNights: 14, tokenBalance: 30, vouchCount: 3 },
          config,
        ),
      ).toBe('ready');
    });
  });

  describe('scoreCitizenRecommendation', () => {
    it('weights nights 60% and tokens 40% by default', () => {
      const score = scoreCitizenRecommendation(7, 15, 14, 30);
      expect(score.nightsProgress).toBeCloseTo(0.5);
      expect(score.tokensProgress).toBeCloseTo(0.5);
      expect(score.score).toBeCloseTo(0.5);
      expect(score.nightsShort).toBe(7);
      expect(score.tokensShort).toBe(15);
    });

    it('caps progress at 1', () => {
      const score = scoreCitizenRecommendation(100, 100, 14, 30);
      expect(score.nightsProgress).toBe(1);
      expect(score.tokensProgress).toBe(1);
      expect(score.score).toBe(1);
    });
  });

  describe('countVotesForUserInWindow', () => {
    it('counts proposals where the user voted including abstain', () => {
      const now = new Date('2026-08-01');
      const count = countVotesForUserInWindow(
        [
          {
            votes: {
              yes: [{ userId: 'u1', votedAt: '2026-06-01' }],
            },
          },
          {
            votes: {
              abstain: [{ userId: 'u1', votedAt: '2025-09-01' }],
            },
          },
          {
            votes: {
              no: [{ userId: 'u2', votedAt: '2026-06-01' }],
            },
          },
        ],
        'u1',
        1,
        now,
      );
      expect(count).toBe(2);
    });

    it('returns null when vote data is missing or unusable', () => {
      expect(countVotesForUserInWindow(null, 'u1', 1)).toBe(null);
      expect(countVotesForUserInWindow(undefined, 'u1', 1)).toBe(null);
      expect(countVotesForUserInWindow([{}], 'u1', 1)).toBe(null);
    });
  });

  describe('sorting', () => {
    it('sorts recommended by score then nights', () => {
      const sorted = sortRecommendedByScore([
        { score: 0.4, nights: 20, tokens: 5 },
        { score: 0.8, nights: 5, tokens: 30 },
        { score: 0.8, nights: 10, tokens: 20 },
      ]);
      expect(sorted.map((r) => r.nights)).toEqual([10, 5, 20]);
    });
  });
});
