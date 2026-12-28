import { screen } from '@testing-library/react';

import LearnCategoriesNav from '.';
import { renderWithNextIntl } from '../../test/utils';

describe('LearnCategoriesNav', () => {
  it('skips lessons without a category', () => {
    renderWithNextIntl(
      <LearnCategoriesNav
        categories={['farming', undefined, ''] as string[]}
        currentCategory="all"
      />,
    );

    expect(
      screen.getAllByRole('link').map((link) => link.getAttribute('href')),
    ).toEqual(['/learn/category/all', '/learn/category/farming']);
  });
});
