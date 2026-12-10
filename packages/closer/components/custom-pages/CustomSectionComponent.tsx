import dynamic from 'next/dynamic';

import React from 'react';

import { isDynamicBlockType } from '../../constants/dynamicBlockTypes';
import { useEmailGate } from '../../hooks/useEmailGate';
import type { SectionBackground } from '../../types/page';
import { getSectionBackgroundClass } from './sectionBackground';

const CustomBarChart = dynamic(() => import('./CustomBarChart'));
const CustomCTA = dynamic(() => import('./CustomCTA'));
const CustomCitizenProgressBar = dynamic(
  () => import('./CustomCitizenProgressBar'),
);
const CustomCitizenshipStatus = dynamic(
  () => import('./CustomCitizenshipStatus'),
);
const CustomCohousingApplication = dynamic(
  () => import('./CustomCohousingApplication'),
);
const CustomCollapsibleFaq = dynamic(() => import('./CustomCollapsibleFaq'));
const CustomDailyContribution = dynamic(
  () => import('./CustomDailyContribution'),
);
const CustomDataTable = dynamic(() => import('./CustomDataTable'));
const CustomDataroom = dynamic(() => import('./CustomDataroom'));
const CustomDocuments = dynamic(() => import('./CustomDocuments'));
const CustomEmailGate = dynamic(() => import('./CustomEmailGate'));
const CustomEventsCalendar = dynamic(() => import('./CustomEventsCalendar'));
const CustomFaqs = dynamic(() => import('./CustomFaqs'));
const CustomFinancedTokensStart = dynamic(
  () => import('./CustomFinancedTokensStart'),
);
const CustomFloatingBuyTokens = dynamic(
  () => import('./CustomFloatingBuyTokens'),
);
const CustomFlowDiagram = dynamic(() => import('./CustomFlowDiagram'));
const CustomFundraiserDonate = dynamic(
  () => import('./CustomFundraiserDonate'),
);
const CustomFundraiserMilestones = dynamic(
  () => import('./CustomFundraiserMilestones'),
);
const CustomFundraiserPromo = dynamic(() => import('./CustomFundraiserPromo'));
const CustomFundraiserRewards = dynamic(
  () => import('./CustomFundraiserRewards'),
);
const CustomHero = dynamic(() => import('./CustomHero'));
const CustomListing = dynamic(() => import('./CustomListing'));
const CustomListingsPreviews = dynamic(
  () => import('./CustomListingsPreviews'),
);
const CustomMedia = dynamic(() => import('./CustomMedia'));
const CustomPastEvents = dynamic(() => import('./CustomPastEvents'));
const CustomPressContact = dynamic(() => import('./CustomPressContact'));
const CustomPressHighlights = dynamic(() => import('./CustomPressHighlights'));
const CustomPressPodcasts = dynamic(() => import('./CustomPressPodcasts'));
const CustomPressPublications = dynamic(
  () => import('./CustomPressPublications'),
);
const CustomPressStats = dynamic(() => import('./CustomPressStats'));
const CustomPriceHistory = dynamic(() => import('./CustomPriceHistory'));
const CustomProjectList = dynamic(() => import('./CustomProjectList'));
const CustomPromoCard = dynamic(() => import('./CustomPromoCard'));
const CustomReviews = dynamic(() => import('./CustomReviews'));
const CustomRichText = dynamic(() => import('./CustomRichText'));
const CustomStats = dynamic(() => import('./CustomStats'));
const CustomStaySearch = dynamic(() => import('./CustomStaySearch'));
const CustomSubscriptionPlans = dynamic(
  () => import('./CustomSubscriptionPlans'),
);
const CustomSupplyGraph = dynamic(() => import('./CustomSupplyGraph'));
const CustomTeamDepartments = dynamic(() => import('./CustomTeamDepartments'));
const CustomTeamDirectory = dynamic(() => import('./CustomTeamDirectory'));
const CustomTeamGovernance = dynamic(() => import('./CustomTeamGovernance'));
const CustomTeamJoinCta = dynamic(() => import('./CustomTeamJoinCta'));
const CustomTeamMembers = dynamic(() => import('./CustomTeamMembers'));
const CustomTeamPartners = dynamic(() => import('./CustomTeamPartners'));
const CustomTeamStructure = dynamic(() => import('./CustomTeamStructure'));
const CustomTestimonials = dynamic(() => import('./CustomTestimonials'));
const CustomTextBlock = dynamic(() => import('./CustomTextBlock'));
const CustomTextCard = dynamic(() => import('./CustomTextCard'));
const CustomTimeline = dynamic(() => import('./CustomTimeline'));
const CustomTokenContractsPromo = dynamic(
  () => import('./CustomTokenContractsPromo'),
);
const CustomTokenFinancePromo = dynamic(
  () => import('./CustomTokenFinancePromo'),
);
const CustomTokenOnboardingPromo = dynamic(
  () => import('./CustomTokenOnboardingPromo'),
);
const CustomTokenBuyPromo = dynamic(() =>
  import('./CustomTokenPagePromo').then((m) => m.CustomTokenBuyPromo),
);
const CustomTokenStats = dynamic(() => import('./CustomTokenStats'));
const CustomUpcomingEvents = dynamic(() => import('./CustomUpcomingEvents'));
const CustomVideoEmbed = dynamic(() => import('./CustomVideoEmbed'));
const CustomVolunteerCta = dynamic(() => import('./CustomVolunteerCta'));
const CustomWebinar = dynamic(() => import('./CustomWebinar'));

const CustomPhotoGallery = dynamic(() => import('./CustomPhotoGallery'), {
  ssr: false,
});

const componentRegistry: Record<string, React.ComponentType<any>> = {
  promoCard: CustomPromoCard,
  text: CustomTextCard,
  listing: CustomListing,
  hero: CustomHero,
  gallery: CustomPhotoGallery,
  events: CustomUpcomingEvents,
  upcomingEvents: CustomUpcomingEvents,
  pastEvents: CustomPastEvents,
  eventsCalendar: CustomEventsCalendar,
  faqs: CustomFaqs,
  collapsibleFaq: CustomCollapsibleFaq,
  richText: CustomRichText,
  videoEmbed: CustomVideoEmbed,
  media: CustomMedia,
  textBlock: CustomTextBlock,
  staySearch: CustomStaySearch,
  bookAStay: CustomStaySearch,
  features: CustomListing,
  timeline: CustomTimeline,
  testimonials: CustomTestimonials,
  stats: CustomStats,
  cta: CustomCTA,
  fundraiserPromo: CustomFundraiserPromo,
  fundraiserDonate: CustomFundraiserDonate,
  // Deprecated ids kept so pages saved before the rename still render.
  fundraiser: CustomFundraiserPromo,
  fundraiserProgress: CustomFundraiserDonate,
  fundraiserMilestones: CustomFundraiserMilestones,
  fundraiserRewards: CustomFundraiserRewards,
  tokenStats: CustomTokenStats,
  tokenOnboarding: CustomTokenOnboardingPromo,
  tokenContracts: CustomTokenContractsPromo,
  tokenBuy: CustomTokenBuyPromo,
  tokenFinance: CustomTokenFinancePromo,
  webinar: CustomWebinar,
  floatingBuyTokens: CustomFloatingBuyTokens,
  supplyGraph: CustomSupplyGraph,
  priceHistory: CustomPriceHistory,
  citizenProgressBar: CustomCitizenProgressBar,
  citizenshipStatus: CustomCitizenshipStatus,
  financedTokensStart: CustomFinancedTokensStart,
  cohousingApplication: CustomCohousingApplication,
  listingsPreviews: CustomListingsPreviews,
  reviews: CustomReviews,
  volunteerCta: CustomVolunteerCta,
  projectList: CustomProjectList,
  dailyContribution: CustomDailyContribution,
  subscriptionPlans: CustomSubscriptionPlans,
  teamStructure: CustomTeamStructure,
  teamMembers: CustomTeamMembers,
  teamDirectory: CustomTeamDirectory,
  teamDepartments: CustomTeamDepartments,
  teamPartners: CustomTeamPartners,
  teamGovernance: CustomTeamGovernance,
  teamJoinCta: CustomTeamJoinCta,
  pressStats: CustomPressStats,
  pressPublications: CustomPressPublications,
  pressHighlights: CustomPressHighlights,
  pressPodcasts: CustomPressPodcasts,
  pressContact: CustomPressContact,
  // Deprecated: superseded by the individual blocks the /dataroom page is now
  // built from. Kept so pages that still have a saved `dataroom` block render.
  dataroom: CustomDataroom,
  emailGate: CustomEmailGate,
  dataTable: CustomDataTable,
  documents: CustomDocuments,
  barChart: CustomBarChart,
  flowDiagram: CustomFlowDiagram,
};

const CustomSectionComponent: React.FC<{
  type: string;
  data: any;
  embedded?: boolean;
  isFirstSection?: boolean;
}> = ({ type, data, embedded, isFirstSection }) => {
  const { isReady, isUnlocked } = useEmailGate();
  const Component = componentRegistry[type];
  if (!Component) return null;
  const background =
    (data?.background as SectionBackground | undefined) ?? undefined;
  const bgClass = isDynamicBlockType(type)
    ? ''
    : getSectionBackgroundClass(background);
  const settings = data?.settings ?? {};
  const content = data?.content ?? {};
  // Blocks placed after an `emailGate` can opt into staying hidden until the
  // visitor unlocks the page. The editor always shows them.
  if (
    settings.gatedByEmail === true &&
    !embedded &&
    (!isReady || !isUnlocked)
  ) {
    return null;
  }
  const usesInternalBackground = type === 'hero';
  const block = (
    <Component
      settings={settings}
      content={content}
      embedded={embedded}
      background={background}
      isFirstSection={isFirstSection}
    />
  );
  if (bgClass && !usesInternalBackground) {
    return <div className={`w-full ${bgClass}`}>{block}</div>;
  }
  return <div className="w-full">{block}</div>;
};

export default CustomSectionComponent;
