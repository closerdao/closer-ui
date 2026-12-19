import { screen } from '@testing-library/react';

import { renderWithNextIntl } from '../../../test/utils';
import JsonDrawer from '../JsonDrawer';

describe('JsonDrawer', () => {
  it('labels the payload with the call the editor saves through', () => {
    renderWithNextIntl(
      <JsonDrawer
        open
        onClose={() => undefined}
        payload={{ title: 'About' }}
      />,
    );

    expect(screen.getByText('page.update')).toBeInTheDocument();
    expect(screen.queryByText('PATCH /page/:id')).toBeNull();
  });
});
