import { act, fireEvent, screen } from '@testing-library/react';

import { renderWithNextIntl } from '../../test/utils';
import { checkStayListingAvailability } from '../../utils/stays.api';
import StayHourlyPicker from './stayHourlyPicker';

jest.mock('../../hooks/useConfig', () => ({
  useConfig: () => ({ TIME_ZONE: 'Europe/Lisbon' }),
}));

jest.mock('../../utils/stays.api', () => ({
  checkStayListingAvailability: jest.fn(),
}));

let pickedHours: { hour: string; isAvailable: boolean }[] = [];
jest.mock('../DateTimePicker', () => ({
  __esModule: true,
  default: ({ setStartDate, hourAvailability }: any) => {
    pickedHours = hourAvailability;
    return (
      <button type="button" onClick={() => setStartDate('2030-04-20')}>
        pick day
      </button>
    );
  },
}));

const listing = { _id: 'sauna', name: 'Sauna' } as any;

const pickDay = async () => {
  renderWithNextIntl(
    <StayHourlyPicker
      listing={listing}
      adults={1}
      isCreating={false}
      onReserve={jest.fn()}
    />,
  );
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'pick day' }));
  });
};

describe('StayHourlyPicker', () => {
  afterEach(() => jest.useRealTimers());

  it('closes the hours of the venue day that have already started', async () => {
    // 10:30 in Lisbon (UTC+1 in April).
    jest.useFakeTimers().setSystemTime(new Date('2030-04-20T09:30:00Z'));
    (checkStayListingAvailability as jest.Mock).mockResolvedValue({
      availability: [
        { hour: '08:00', isAvailable: true },
        { hour: '09:00', isAvailable: true },
        { hour: '10:00', isAvailable: true },
      ],
    });
    await pickDay();
    expect(pickedHours).toEqual([
      { hour: '09:00', isAvailable: false },
      { hour: '10:00', isAvailable: false },
      { hour: '11:00', isAvailable: true },
    ]);
  });

  it('says so when the hours cannot be loaded', async () => {
    (checkStayListingAvailability as jest.Mock).mockRejectedValue(
      new Error('down'),
    );
    await pickDay();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Could not load the hours',
    );
  });

  it('says so when the day has no bookable hours', async () => {
    (checkStayListingAvailability as jest.Mock).mockResolvedValue({
      availability: [],
    });
    await pickDay();
    expect(screen.getByText(/No hours left to book/)).toBeInTheDocument();
  });
});
