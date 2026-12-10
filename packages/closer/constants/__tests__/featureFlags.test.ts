import { readFileSync } from 'fs';
import { join } from 'path';

import {
  FEATURE_FLAG_BY_CONFIG,
  getEffectiveAllowedConfigs,
  isConfigUnlockedByEnv,
} from '../featureFlags';

const FLAG_KEYS = [
  'NEXT_PUBLIC_FEATURE_BOOKING',
  'NEXT_PUBLIC_FEATURE_CARROTS',
  'NEXT_PUBLIC_FEATURE_WEB3_WALLET',
  'NEXT_PUBLIC_FEATURE_WEB3_BOOKING',
];

describe('featureFlags — env reads', () => {
  it('reads no env itself, so every read stays in the registry', () => {
    const source = readFileSync(
      join(__dirname, '..', 'featureFlags.ts'),
      'utf8',
    );
    const code = source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/process\.env/);
  });

  it('names the registry env var for each gated group', () => {
    expect(FEATURE_FLAG_BY_CONFIG.booking).toBe('NEXT_PUBLIC_FEATURE_BOOKING');
    expect(FEATURE_FLAG_BY_CONFIG.payment).toBe('NEXT_PUBLIC_FEATURE_BOOKING');
    expect(FEATURE_FLAG_BY_CONFIG.credit).toBe('NEXT_PUBLIC_FEATURE_CARROTS');
    expect(FEATURE_FLAG_BY_CONFIG.residency).toBe(
      'NEXT_PUBLIC_FEATURE_RESIDENCY',
    );
  });
});

describe('featureFlags — gating behaviour', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    FLAG_KEYS.forEach((key) => {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    });
  });

  it('unlocks the booking family when the booking flag is on', () => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'true';
    const allowed = getEffectiveAllowedConfigs();
    expect(allowed).toEqual(
      expect.arrayContaining(['booking', 'booking-rules', 'payment']),
    );
    expect(isConfigUnlockedByEnv('booking')).toBe(true);
  });

  it('keeps a gated group locked when its flag is off', () => {
    process.env.NEXT_PUBLIC_FEATURE_BOOKING = 'false';
    expect(getEffectiveAllowedConfigs()).not.toContain('booking');
    expect(isConfigUnlockedByEnv('booking')).toBe(false);
  });

  it('unlocks the credit group when the carrots flag is on', () => {
    process.env.NEXT_PUBLIC_FEATURE_CARROTS = 'true';
    expect(getEffectiveAllowedConfigs()).toContain('credit');
    expect(isConfigUnlockedByEnv('credit')).toBe(true);
  });

  it('unlocks the token group with either web3 flag', () => {
    process.env.NEXT_PUBLIC_FEATURE_WEB3_WALLET = 'false';
    process.env.NEXT_PUBLIC_FEATURE_WEB3_BOOKING = 'true';
    expect(getEffectiveAllowedConfigs()).toContain('token');
    expect(getEffectiveAllowedConfigs()).not.toContain('governance');
  });

  it('leaves ungated groups unlocked', () => {
    expect(isConfigUnlockedByEnv('events')).toBe(true);
    expect(getEffectiveAllowedConfigs()).toContain('general');
  });
});
