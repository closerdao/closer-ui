import React from 'react';

import { CohousingParticipantView } from '../components/cohousing/cohousingParticipantView';
import { UnitPanel } from '../components/cohousing/cohousingStepPanels';
import { CohousingVerticalTimeline } from '../components/cohousing/cohousingTimeline';
import CustomPressHighlights from '../components/custom-pages/CustomPressHighlights';
import CustomTeamDepartments from '../components/custom-pages/CustomTeamDepartments';
import CustomTeamMembers from '../components/custom-pages/CustomTeamMembers';

import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { getCohousingFlow } from '../constants/cohousingFlow';
import { ConfigProvider } from '../contexts/config';
import messagesBase from '../locales/base-en.json';
import messagesTdf from '../locales/tdf/en.json';
import type { CohousingApplication } from '../types/cohousingApplication';
import {
  COHOUSING_TIER_RESERVATION_EUR,
  getCohousingFinancialSummary,
} from '../utils/cohousingFinancials.helpers';

const renderAs = (appName: 'tdf' | 'my-village', ui: React.ReactElement) =>
  render(
    <ConfigProvider config={{ APP_NAME: appName }}>
      <NextIntlClientProvider
        locale="en"
        messages={
          appName === 'tdf' ? { ...messagesBase, ...messagesTdf } : messagesBase
        }
        timeZone="Europe/Lisbon"
        onError={() => {}}
      >
        {ui}
      </NextIntlClientProvider>
    </ConfigProvider>,
  );

const timelineProps = {
  mode: null,
  onMode: jest.fn(),
  onAdvance: jest.fn(),
  onStepSubmit: jest.fn(),
  currentStepSubmitted: false,
  quizDraftStorageKey: 'k',
};

const stepLabels = (container: HTMLElement) =>
  (container.textContent?.match(/STEP \d\d/g) ?? []).map((s) => s.slice(5));

describe('co-housing flow on a village vs TDF', () => {
  it('keeps the quiz step on TDF and skips it on a village', () => {
    expect(getCohousingFlow(true).steps.map((s) => s.n)).toContain(2);
    const village = getCohousingFlow(false);
    expect(village.steps.some((s) => s.panel === 'quiz')).toBe(false);
    expect(village.steps).toHaveLength(13);
    expect(village.nextStep(1)).toBe(3);
    expect(village.stepPosition(3)).toBe(2);
    expect(village.stepPosition(14)).toBe(13);
  });

  it('shows the TDF quiz on TDF and no quiz step on a village', () => {
    const tdf = renderAs(
      'tdf',
      <CohousingVerticalTimeline {...timelineProps} currentStep={2} />,
    );
    expect(screen.getByText('Co-housing quiz')).toBeTruthy();
    expect(stepLabels(tdf.container)).toHaveLength(14);
    expect(screen.getByText(/TDF co-housing neighborhoods/)).toBeTruthy();
    cleanup();

    const village = renderAs(
      'my-village',
      <CohousingVerticalTimeline {...timelineProps} currentStep={1} />,
    );
    expect(village.queryByText(/quiz/i)).toBeNull();
    expect(stepLabels(village.container)).toEqual(
      Array.from({ length: 13 }, (_, i) => String(i + 1).padStart(2, '0')),
    );
  });

  it('moves a village application stored on step 2 on to the co-signer step', () => {
    const view = renderAs(
      'my-village',
      <CohousingParticipantView
        application={
          {
            _id: 'a1',
            status: 'active',
            currentStep: 2,
          } as CohousingApplication
        }
        onPersist={jest.fn()}
      />,
    );
    expect(view.queryByText(/quiz/i)).toBeNull();
    const active = view.getByText('You are here').closest('div.flex-1');
    expect(active?.textContent).toContain('STEP 02');
    expect(active?.textContent).toContain('Add a co-signer');
    expect(view.container.textContent).toContain('/ 13');
  });

  it('lists TDF units on TDF only', () => {
    renderAs('tdf', <UnitPanel onSubmit={jest.fn()} />);
    expect(screen.getByText('EP-01')).toBeTruthy();
    cleanup();

    const village = renderAs('my-village', <UnitPanel onSubmit={jest.fn()} />);
    expect(village.queryByText('EP-01')).toBeNull();
  });

  it('derives reservation amounts from a tier only when amounts are given', () => {
    const app = { tier: 'standard' } as CohousingApplication;
    expect(
      getCohousingFinancialSummary(app, COHOUSING_TIER_RESERVATION_EUR)
        ?.reservationAmount,
    ).toBe(50000);
    expect(
      getCohousingFinancialSummary(app)?.reservationAmount,
    ).toBeUndefined();
  });
});

describe('page block fallbacks on a village vs TDF', () => {
  it('falls back to TDF copy on TDF and to nothing on a village', () => {
    renderAs('tdf', <CustomTeamMembers />);
    expect(screen.getByText('Samuel Delesque')).toBeTruthy();
    cleanup();

    const village = renderAs('my-village', <CustomTeamMembers />);
    expect(village.queryByText('Samuel Delesque')).toBeNull();
    expect(village.container.textContent).not.toMatch(/team_/);
  });

  it('keeps block content on a village', () => {
    const content = {
      eyebrow: 'In the news',
      items: [{ outlet: 'Local Paper', title: 'Village opens', url: '#' }],
    };
    renderAs('my-village', <CustomPressHighlights content={content} />);
    expect(screen.getByText('In the news')).toBeTruthy();
    expect(screen.getByText('Village opens')).toBeTruthy();
  });

  it('keeps a team block header on a village with no departments', () => {
    renderAs(
      'my-village',
      <CustomTeamDepartments content={{ title: 'Our teams' }} />,
    );
    expect(screen.getByText('Our teams')).toBeTruthy();
  });
});
