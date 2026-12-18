import { useState } from 'react';

import dayjs from 'dayjs';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

import {
  CalendarBar,
  CalendarBlock,
  CalendarMatrix,
  CalendarPeriod,
  DayKey,
  UnitListing,
  isWeekend,
  laneCells,
  listingGroups,
  packLanes,
} from '../../utils/bookingCalendar.helpers';
import { cn } from '../../utils/cn';
import {
  CalendarBooking,
  statusColor,
  stayLabel,
  unitLabel,
  unitName,
} from './shared';

const STICKY = 'sticky left-0 z-10 bg-white';

const dayTint = (day: DayKey, today: DayKey) =>
  cn(day === today ? 'bg-blue-50' : isWeekend(day) && 'bg-gray-50');

const Bar = ({
  bar,
  label,
}: {
  bar: CalendarBar<CalendarBooking>;
  label: string;
}) => (
  <td colSpan={bar.span} className="p-0.5">
    <a
      href={`/stay/${bar.booking.id}`}
      target="_blank"
      rel="noopener noreferrer"
      title={label}
      aria-label={label}
      className={cn(
        'block break-words rounded px-1.5 py-1 text-xs font-medium leading-tight text-white hover:brightness-110',
        statusColor(bar.booking.status),
        bar.continuesBefore && 'rounded-l-none',
        bar.continuesAfter && 'rounded-r-none',
      )}
    >
      {bar.booking.guestName}
    </a>
  </td>
);

const BLOCK_BAR =
  'block w-full break-words rounded bg-gray-400 px-1.5 py-1 text-left text-xs font-medium leading-tight text-white hover:brightness-110';

const WholeProperty = ({
  lanes,
  days,
  today,
  selection,
  onPickDay,
  onRemoveBlock,
}: {
  lanes: CalendarBar<CalendarBlock>[][];
  days: DayKey[];
  today: DayKey;
  selection?: CalendarPeriod;
  onPickDay?: (day: DayKey) => void;
  onRemoveBlock?: (block: CalendarBlock) => void;
}) => {
  const t = useTranslations();
  return (
    <tbody>
      {(lanes.length > 0 ? lanes : [[]]).map((lane, index, all) => (
        <tr key={index} className="border-t border-gray-100">
          {index === 0 && (
            <th
              scope="row"
              rowSpan={all.length}
              className={cn(STICKY, 'break-words px-3 py-1 text-left')}
            >
              {t('booking_calendar_whole_property')}
            </th>
          )}
          {laneCells(lane, days.length).map((cell) => {
            if (!('bar' in cell)) {
              const day = days[cell.day];
              const picked =
                selection !== undefined &&
                selection.start <= day &&
                day <= selection.end;
              return (
                <td key={day} className={cn('p-0', dayTint(day, today))}>
                  {onPickDay && index === 0 && (
                    <button
                      type="button"
                      aria-pressed={picked}
                      aria-label={t('booking_calendar_block_day', {
                        date: dayjs(day).format('dddd D MMMM YYYY'),
                      })}
                      onClick={() => onPickDay(day)}
                      className={cn(
                        'block h-7 w-full hover:bg-gray-200',
                        picked && 'bg-gray-300',
                      )}
                    />
                  )}
                </td>
              );
            }
            const { bar } = cell;
            const block = bar.booking;
            const shape = cn(
              BLOCK_BAR,
              bar.continuesBefore && 'rounded-l-none',
              bar.continuesAfter && 'rounded-r-none',
            );
            return (
              <td key={block.id} colSpan={bar.span} className="p-0.5">
                {onRemoveBlock && block.removable ? (
                  <button
                    type="button"
                    title={block.name}
                    aria-label={t('booking_calendar_remove_block', {
                      name: block.name,
                    })}
                    onClick={() => onRemoveBlock(block)}
                    className={shape}
                  >
                    {block.name}
                  </button>
                ) : block.slug ? (
                  <a
                    href={`/events/${block.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={block.name}
                    className={shape}
                  >
                    {block.name}
                  </a>
                ) : (
                  <span title={block.name} className={shape}>
                    {block.name}
                  </span>
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </tbody>
  );
};

const Lanes = ({
  header,
  lanes,
  days,
  today,
  labelOf,
}: {
  header: string;
  lanes: CalendarBar<CalendarBooking>[][];
  days: DayKey[];
  today: DayKey;
  labelOf: (booking: CalendarBooking) => string;
}) => (
  <>
    {(lanes.length > 0 ? lanes : [[]]).map((lane, index, all) => (
      <tr key={index} className="border-t border-gray-100">
        {index === 0 && (
          <th
            scope="row"
            rowSpan={all.length}
            className={cn(
              STICKY,
              'break-words px-3 py-1 text-left font-normal',
            )}
          >
            {header}
          </th>
        )}
        {laneCells(lane, days.length).map((cell) =>
          'bar' in cell ? (
            <Bar
              key={cell.bar.booking.id}
              bar={cell.bar}
              label={labelOf(cell.bar.booking)}
            />
          ) : (
            <td
              key={days[cell.day]}
              className={dayTint(days[cell.day], today)}
            />
          ),
        )}
      </tr>
    ))}
  </>
);

const RoomMatrix = ({
  matrix,
  days,
  today,
  caption,
  hideEmpty,
  blockLanes,
  selection,
  onPickDay,
  onRemoveBlock,
}: {
  matrix: CalendarMatrix<CalendarBooking, UnitListing>;
  days: DayKey[];
  today: DayKey;
  caption: string;
  hideEmpty: boolean;
  blockLanes: CalendarBar<CalendarBlock>[][];
  selection?: CalendarPeriod;
  onPickDay?: (day: DayKey) => void;
  onRemoveBlock?: (block: CalendarBlock) => void;
}) => {
  const t = useTranslations();
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const listingsById = new Map(
    matrix.groups.map((g) => [g.listing._id, g.listing]),
  );

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
      <table
        className="w-full table-fixed border-collapse text-xs"
        style={{ minWidth: `${10 + days.length * 2.5}rem` }}
      >
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th
              scope="col"
              className={cn(
                STICKY,
                'z-20 w-40 bg-gray-50 px-3 py-1 text-left font-medium',
              )}
            >
              {t('booking_calendar_unit_column')}
            </th>
            {days.map((day) => (
              <th
                key={day}
                scope="col"
                aria-current={day === today ? 'date' : undefined}
                className={cn(
                  'px-1 py-1 text-center font-medium text-gray-600',
                  day === today
                    ? 'bg-blue-100'
                    : isWeekend(day)
                      ? 'bg-gray-100'
                      : 'bg-gray-50',
                )}
              >
                <abbr
                  title={dayjs(day).format('dddd D MMMM YYYY')}
                  className="no-underline"
                >
                  <span className="block">{dayjs(day).format('dd')}</span>
                  <span className="block">{dayjs(day).format('D')}</span>
                </abbr>
              </th>
            ))}
          </tr>
        </thead>

        <WholeProperty
          lanes={blockLanes}
          days={days}
          today={today}
          selection={selection}
          onPickDay={onPickDay}
          onRemoveBlock={onRemoveBlock}
        />

        {matrix.unassigned.length > 0 && (
          <tbody>
            <Lanes
              header={t('booking_calendar_unassigned')}
              lanes={packLanes(matrix.unassigned)}
              days={days}
              today={today}
              labelOf={(booking) =>
                stayLabel(
                  booking,
                  [
                    listingsById.get(booking.listing)?.name,
                    t('booking_calendar_unassigned'),
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  t,
                )
              }
            />
          </tbody>
        )}

        {listingGroups(matrix, toggled, hideEmpty).map(
          ({ listing, rows, booked, total, isOpen }) => (
            <tbody key={listing._id}>
              <tr className="border-t border-gray-200 bg-gray-50">
                <th
                  scope="rowgroup"
                  colSpan={days.length + 1}
                  className="px-3 py-1 text-left text-sm font-semibold"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setToggled({ ...toggled, [listing._id]: !isOpen })
                    }
                    className="sticky left-3 flex items-center gap-1.5 font-semibold"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                    {listing.name}
                    <span className="font-normal text-gray-600">
                      {t('booking_calendar_group_booked', { booked, total })}
                    </span>
                  </button>
                </th>
              </tr>
              {isOpen &&
                rows.map(({ unit, lanes }) => (
                  <Lanes
                    key={unit.number}
                    header={unitName(listing, unit, t)}
                    lanes={lanes}
                    days={days}
                    today={today}
                    labelOf={(booking) =>
                      stayLabel(booking, unitLabel(listing, unit, t), t)
                    }
                  />
                ))}
            </tbody>
          ),
        )}
      </table>
    </div>
  );
};

export default RoomMatrix;
