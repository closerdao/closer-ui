import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fromJS } from 'immutable';

import { configDescription } from '../../config';
import { HIDDEN_CONFIGS } from '../../constants/featureFlags';
import { renderWithNextIntl } from '../../test/utils';
import { capitalizeFirstLetter } from '../../utils/learn.helpers';
import ConfigPage from './config';

const UNDECLARED_BUCKETS = ['emails', 'platform-keys'];
const UNDECLARED_BUCKET_VALUE = 'undeclared-bucket-value';
const UNDECLARED_FIELD_VALUE = 'undeclared-field-value';
const PLATFORM_NAME = 'Sunny Village';

let storedConfigs: { slug: string; value: Record<string, unknown> }[] = [];
// Same reference per call, like the real store, or the page's `[myConfigs]` effect loops.
let storedConfigsImmutable: any = null;

jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({ user: { _id: 'u1', roles: ['admin'] } }),
}));

// useRBAC fetches through a module the global api mock misses.
jest.mock('../../hooks/useRBAC', () => {
  const stub = () => ({
    hasAccess: () => true,
    config: {},
    rbacLiveRevision: 1,
  });
  return { __esModule: true, default: stub, useRBAC: stub };
});

jest.mock('../../contexts/platform', () => ({
  usePlatform: () => ({
    platform: {
      config: {
        get: jest.fn().mockResolvedValue({}),
        getOne: jest.fn().mockResolvedValue({}),
        patch: jest.fn().mockResolvedValue({}),
        post: jest.fn().mockResolvedValue({}),
        find: () => storedConfigsImmutable,
        findOne: (slug: string) => {
          const found = storedConfigs.find((c) => c.slug === slug);
          return found ? fromJS(found) : undefined;
        },
      },
    },
  }),
}));

const declaredSlugs = configDescription.map((config) => config.slug);
const shownSlugs = declaredSlugs.filter(
  (slug) => !HIDDEN_CONFIGS.includes(slug),
);

describe('admin config — buckets on the page', () => {
  beforeEach(() => {
    storedConfigs = [
      ...declaredSlugs.map((slug) => ({ slug, value: { enabled: true } })),
      ...UNDECLARED_BUCKETS.map((slug) => ({
        slug,
        value: { enabled: true, template: UNDECLARED_BUCKET_VALUE },
      })),
    ].map((config) =>
      config.slug === 'general'
        ? {
            ...config,
            value: {
              ...config.value,
              platformName: PLATFORM_NAME,
              internalToken: UNDECLARED_FIELD_VALUE,
            },
          }
        : config,
    );
    storedConfigsImmutable = fromJS(storedConfigs);
  });

  it('lists every bucket the schema declares, by name', () => {
    renderWithNextIntl(<ConfigPage />);

    shownSlugs.forEach((slug) => {
      expect(
        screen.getAllByText(capitalizeFirstLetter(slug)).length,
      ).toBeGreaterThan(0);
    });
  });

  it('shows nothing of a stored bucket the schema does not declare', () => {
    const { container } = renderWithNextIntl(<ConfigPage />);

    UNDECLARED_BUCKETS.forEach((slug) => {
      expect(
        screen.queryByText(capitalizeFirstLetter(slug)),
      ).not.toBeInTheDocument();
    });
    expect(container).not.toHaveTextContent(UNDECLARED_BUCKET_VALUE);
    expect(
      screen.queryByDisplayValue(UNDECLARED_BUCKET_VALUE),
    ).not.toBeInTheDocument();
  });

  it('shows only the declared fields of a bucket it opens', async () => {
    renderWithNextIntl(<ConfigPage />);

    await userEvent.click(screen.getByText('General'));

    expect(screen.getByDisplayValue(PLATFORM_NAME)).toBeInTheDocument();
    expect(
      screen.queryByDisplayValue(UNDECLARED_FIELD_VALUE),
    ).not.toBeInTheDocument();
  });
});
