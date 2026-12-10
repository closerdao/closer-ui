import { useTranslations } from 'next-intl';

import Checkbox from '../ui/Checkbox';

interface Props {
  options: readonly string[];
  defaults: readonly string[];
  statuses: readonly string[];
  onChange: (statuses: string[]) => void;
}

const StatusFilter = ({ options, defaults, statuses, onChange }: Props) => {
  const t = useTranslations();

  const toggleStatus = (status: string) =>
    onChange(
      statuses.includes(status)
        ? statuses.filter((picked) => picked !== status)
        : [...statuses, status],
    );

  return (
    <fieldset aria-label={t('booking_card_status')}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-gray-700">
          {t('booking_card_status')}
        </span>
        <div className="flex gap-2 text-xs">
          <button
            type="button"
            className="text-gray-500 underline hover:text-gray-700"
            onClick={() => onChange([...options])}
          >
            {t('bookings_filter_status_all')}
          </button>
          <button
            type="button"
            className="text-gray-500 underline hover:text-gray-700"
            onClick={() => onChange([...defaults])}
          >
            {t('bookings_filter_status_default')}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-3">
        {options.map((status) => (
          <Checkbox
            key={status}
            id={`bookings-status-${status}`}
            className="mb-0"
            isChecked={statuses.includes(status)}
            onChange={() => toggleStatus(status)}
          >
            <span className="text-sm">
              {t(`bookings_filter_status_${status}`)}
            </span>
          </Checkbox>
        ))}
      </div>
    </fieldset>
  );
};

export default StatusFilter;
