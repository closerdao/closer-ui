import { DayPicker } from 'react-day-picker';
import 'react-day-picker/dist/style.css';

import dayjs from 'dayjs';
import { useTranslations } from 'next-intl';

import { DateMode, DayRange, nextDayRange } from '../../utils/hostBookingList';
import { Button } from '../ui';

export const DATE_MODES: DateMode[] = ['staying', 'arriving', 'departing'];

interface Props {
  mode: DateMode;
  range: DayRange | null;
  onModeChange: (mode: DateMode) => void;
  onRangeChange: (range: DayRange | null) => void;
}

const DateRangeFilter = ({
  mode,
  range,
  onModeChange,
  onRangeChange,
}: Props) => {
  const t = useTranslations();

  return (
    <div className="flex flex-col gap-3">
      <div
        role="group"
        aria-label={t('bookings_date_mode_label')}
        className="flex rounded-lg border border-gray-200 p-0.5"
      >
        {DATE_MODES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={mode === option}
            onClick={() => onModeChange(option)}
            className={`flex-1 rounded-md px-3 py-1.5 text-sm transition-colors ${
              mode === option
                ? 'bg-accent text-white'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            {t(`bookings_date_mode_${option}`)}
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-500">
        {t(`bookings_date_mode_${mode}_hint`)}
      </p>
      <DayPicker
        mode="range"
        numberOfMonths={1}
        defaultMonth={range ? dayjs(range.from).toDate() : new Date()}
        selected={
          range
            ? { from: dayjs(range.from).toDate(), to: dayjs(range.to).toDate() }
            : undefined
        }
        onSelect={(_, day) =>
          onRangeChange(nextDayRange(range, dayjs(day).format('YYYY-MM-DD')))
        }
      />
      <Button
        isEnabled={Boolean(range)}
        variant="secondary"
        size="small"
        onClick={() => onRangeChange(null)}
      >
        {t('booking_requests_clear_dates_button')}
      </Button>
    </div>
  );
};

export default DateRangeFilter;
