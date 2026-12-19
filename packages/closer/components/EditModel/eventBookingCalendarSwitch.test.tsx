import { fireEvent, screen, waitFor } from '@testing-library/react';

import models from '../../models';
import { renderWithNextIntl } from '../../test/utils';
import EditModel from './EditModel';

const mockUser = { _id: 'u1', roles: [] as string[] };
jest.mock('../../contexts/auth', () => ({
  useAuth: () => ({ user: mockUser, isAuthenticated: true }),
}));

const SWITCH_LABEL = 'Should this event block the booking calendar?';
const EVENT = {
  name: 'Solstice',
  start: '2027-06-20T10:00:00.000Z',
  end: '2027-06-21T10:00:00.000Z',
};

const renderEventForm = (initialData: Record<string, unknown>, id?: string) => {
  const save = jest.fn().mockResolvedValue({});
  const { container } = renderWithNextIntl(
    <EditModel
      endpoint="/event"
      id={id}
      fields={models.event as any}
      initialData={initialData}
      load={jest.fn()}
      save={save}
      remove={jest.fn()}
    />,
  );
  const submit = async () => {
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(save).toHaveBeenCalled());
    return save.mock.calls[0][0];
  };
  return { submit };
};

describe('event form booking calendar switch', () => {
  it('is shown to a host, who can turn it on', async () => {
    mockUser.roles = ['space-host'];
    const { submit } = renderEventForm({ ...EVENT }, 'e1');

    fireEvent.click(screen.getByLabelText(SWITCH_LABEL));

    expect(await submit()).toMatchObject({ blocksBookingCalendar: true });
  });

  it('is hidden from a member creating an event and left out of what is saved', async () => {
    mockUser.roles = ['member'];
    const { submit } = renderEventForm({
      ...EVENT,
      blocksBookingCalendar: true,
    });

    expect(screen.queryByLabelText(SWITCH_LABEL)).not.toBeInTheDocument();
    expect(await submit()).not.toHaveProperty('blocksBookingCalendar');
  });

  it('is hidden from a member editing an event that blocks the calendar, and the edit leaves it alone', async () => {
    mockUser.roles = ['member'];
    const { submit } = renderEventForm(
      { ...EVENT, blocksBookingCalendar: true },
      'e1',
    );

    expect(screen.queryByLabelText(SWITCH_LABEL)).not.toBeInTheDocument();
    expect(await submit()).not.toHaveProperty('blocksBookingCalendar');
  });
});
