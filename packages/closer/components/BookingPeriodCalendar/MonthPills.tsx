import dayjs from 'dayjs';
import { useTranslations } from 'next-intl';

import {
  CalendarPeriod,
  DayKey,
  DayOccupancy,
  OccupancyLevel,
  getPeriod,
  gridDays,
  occupancyLevel,
  periodDays,
} from '../../utils/bookingCalendar.helpers';
import { cn } from '../../utils/cn';

const LEVEL_COLORS: Record<OccupancyLevel, string> = {
  low: 'bg-green-100 text-green-800',
  high: 'bg-yellow-100 text-yellow-800',
  full: 'bg-red-100 text-red-800',
};

const MonthPills = ({
  period,
  occupancy,
  today,
  onSelectDay,
}: {
  period: CalendarPeriod;
  occupancy: DayOccupancy[];
  today: DayKey;
  onSelectDay: (day: DayKey) => void;
}) => {
  const t = useTranslations();
  const cells = gridDays(period);
  const weekdays = periodDays(getPeriod('fortnight', period.start)).slice(0, 7);
  const indexOf = new Map(periodDays(period).map((day, i) => [day, i]));

  return (
    <div className="grid grid-cols-7 gap-1">
      {weekdays.map((day) => (
        <div
          key={`weekday-${day}`}
          aria-hidden="true"
          className="text-center text-xs font-medium text-gray-600"
        >
          {dayjs(day).format('dd')}
        </div>
      ))}
      {cells.map((day, i) => {
        if (!day) return <div key={`pad-${i}`} />;
        const counts = occupancy[indexOf.get(day)!];
        return (
          <button
            key={day}
            type="button"
            onClick={() => onSelectDay(day)}
            aria-current={day === today ? 'date' : undefined}
            aria-label={t('booking_calendar_day_occupancy', {
              date: dayjs(day).format('D MMMM YYYY'),
              booked: counts.booked,
              total: counts.total,
            })}
            className={cn(
              'flex flex-col items-center gap-0.5 rounded-md border border-gray-100 py-1',
              day === today && 'ring-2 ring-blue-400',
            )}
          >
            <span className="text-sm">{dayjs(day).format('D')}</span>
            <span
              className={cn(
                'rounded-full px-1.5 text-[10px] font-medium',
                LEVEL_COLORS[occupancyLevel(counts)],
              )}
            >
              {counts.booked}/{counts.total}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export default MonthPills;
