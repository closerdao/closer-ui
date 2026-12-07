import type { NextPageContext } from 'next';

import StayBookingSummaryPage from '../pages/stay/[slug]/index';
import { trpcMock } from './trpcMock';

jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

const STAY_ID = '6a8b2dd0d70758e3651fe31f';

const getInitialProps = StayBookingSummaryPage.getInitialProps as (
  context: NextPageContext,
) => Promise<Record<string, unknown>>;

const buildContext = (query: NextPageContext['query']) =>
  ({ query, req: undefined, res: undefined }) as unknown as NextPageContext;

describe('stay detail getInitialProps', () => {
  beforeEach(() => {
    trpcMock.stay.get.query.mockReset();
    trpcMock.booking.get.query.mockReset();
    trpcMock.stay.get.query.mockResolvedValue(null);
    trpcMock.booking.get.query.mockResolvedValue(null);
  });

  it('does not fetch a stay when the route param is missing', async () => {
    const props = await getInitialProps(buildContext({}));

    expect(trpcMock.stay.get.query).not.toHaveBeenCalled();
    expect(trpcMock.booking.get.query).not.toHaveBeenCalled();
    expect(props.booking).toBeNull();
  });

  it('fetches the stay and booking for a valid id', async () => {
    await getInitialProps(buildContext({ slug: STAY_ID }));

    expect(trpcMock.stay.get.query).toHaveBeenCalledWith({ id: STAY_ID });
    expect(trpcMock.booking.get.query).toHaveBeenCalledWith({ id: STAY_ID });
  });
});
