import { Village, VillageOnboardingStatus } from '../../types/village';
import {
  countVillagesByDeployFilter,
  filterVillagesByDeployStatus,
  getVillageDeployPhase,
} from '../village.utils';

const row = (name: string, onboardingStatus?: VillageOnboardingStatus) =>
  ({ name, onboardingStatus }) as Pick<Village, 'name' | 'onboardingStatus'>;

const villages = [
  row('a', 'live'),
  row('b', 'failed'),
  row('c', 'deploying'),
  row('d'),
  row('e', 'failed'),
  row('f', 'deploy_requested'),
];

const names = (list: { name: string }[]) => list.map((item) => item.name);

describe('getVillageDeployPhase', () => {
  it('maps each status onto its pipeline phase', () => {
    expect(getVillageDeployPhase('deploy_requested')).toBe('in_progress');
    expect(getVillageDeployPhase('deploying')).toBe('in_progress');
    expect(getVillageDeployPhase('subscribed')).toBe('onboarding');
    expect(getVillageDeployPhase('failed')).toBe('failed');
    expect(getVillageDeployPhase('retired')).toBe('retired');
  });

  it('treats a missing status as map-only', () => {
    expect(getVillageDeployPhase(undefined)).toBe('listed');
  });
});

describe('countVillagesByDeployFilter', () => {
  it('counts every filter, with all as the total', () => {
    expect(countVillagesByDeployFilter(villages)).toEqual({
      all: 6,
      failed: 2,
      deploy_requested: 1,
      deploying: 1,
      live: 1,
    });
  });

  it('counts zero on an empty list', () => {
    expect(countVillagesByDeployFilter([])).toEqual({
      all: 0,
      failed: 0,
      deploy_requested: 0,
      deploying: 0,
      live: 0,
    });
  });
});

describe('filterVillagesByDeployStatus', () => {
  it('lifts failed deploys to the top of all, keeping order otherwise', () => {
    expect(names(filterVillagesByDeployStatus(villages, 'all'))).toEqual([
      'b',
      'e',
      'a',
      'c',
      'd',
      'f',
    ]);
  });

  it('keeps only the chosen status', () => {
    expect(names(filterVillagesByDeployStatus(villages, 'failed'))).toEqual([
      'b',
      'e',
    ]);
    expect(
      names(filterVillagesByDeployStatus(villages, 'deploy_requested')),
    ).toEqual(['f']);
    expect(names(filterVillagesByDeployStatus(villages, 'live'))).toEqual([
      'a',
    ]);
  });

  it('does not mutate the input', () => {
    const input = [...villages];
    filterVillagesByDeployStatus(input, 'all');
    expect(names(input)).toEqual(names(villages));
  });
});
