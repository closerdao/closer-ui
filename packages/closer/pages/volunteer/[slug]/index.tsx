import Metatags from '../../../components/Metatags';
import VolunteerEventView from '../../../components/VolunteerEventView';

import { convert } from 'html-to-text';
import { NextPageContext } from 'next';
import { useTranslations } from 'next-intl';

import config from '../../../configCached';
import { VolunteerOpportunity } from '../../../types/api';
import { fetchVolunteer } from '../../../utils/community';
import { isFeatureEnabled } from '../../../utils/featureRegistry';
import NotFoundPage from '../../not-found';

interface Props {
  volunteer: VolunteerOpportunity;
  descriptionText?: string;
}

const VolunteerPage = ({ volunteer, descriptionText }: Props) => {
  const t = useTranslations();
  const { photo, name } = volunteer || {};

  if (!isFeatureEnabled('volunteering', config)) return <NotFoundPage />;
  if (!volunteer)
    return <NotFoundPage error={t('volunteer_page_does_not_exist')} />;

  return (
    <>
      <Metatags
        imageId={photo}
        title={name}
        description={descriptionText || ''}
      />
      <VolunteerEventView volunteer={volunteer} />
    </>
  );
};

VolunteerPage.getInitialProps = async (context: NextPageContext) => {
  if (context.res && !isFeatureEnabled('volunteering', config))
    context.res.statusCode = 404;
  try {
    const id = context.query.slug;
    const volunteer = await fetchVolunteer(String(id));

    const options = {
      baseElements: { selectors: ['p', 'h2', 'span'] },
    };
    const descriptionText = convert(volunteer.description, options)
      .trim()
      .slice(0, 100);

    return {
      volunteer,
      descriptionText,
    };
  } catch (error) {
    console.error(error);
    return {
      volunteer: null,
      descriptionText: null,
    };
  }
};

export default VolunteerPage;
