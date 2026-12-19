import { fireEvent, screen, waitFor } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import { patchMe } from '../../utils/users';
import VolunteerOrResidenceApplication from './VolunteerOrResidenceApplication';

const USER_ID = 'user_1';

jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({
    user: {
      _id: 'user_1',
      screenname: 'Ada',
      roles: ['member'],
      preferences: {
        skills: ['cooking'],
        diet: ['vegan'],
        superpower: 'Listening',
        sharedAccomodation: 'yes',
      },
    },
  }),
}));

jest.mock('../../contexts/platform', () => ({
  usePlatform: () => ({ platform: {} }),
}));

jest.mock('../../utils/users', () => ({
  patchMe: jest.fn(() => Promise.resolve()),
}));

describe('VolunteerOrResidenceApplication', () => {
  it('saves skills and diet without dropping the other stored preferences', async () => {
    renderWithNextIntl(
      <VolunteerOrResidenceApplication
        volunteerConfig={{ skills: 'cooking', diet: 'vegan' } as any}
        type="volunteer"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() =>
      expect(patchMe).toHaveBeenCalledWith({}, USER_ID, {
        preferences: {
          skills: ['cooking'],
          diet: ['vegan'],
          superpower: 'Listening',
          sharedAccomodation: 'yes',
        },
      }),
    );
  });
});
