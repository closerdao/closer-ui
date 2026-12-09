import { type MouseEvent, useState } from 'react';

import { useTranslations } from 'next-intl';

import { ObjectId } from '../utils/bsonObjectId';
import { normalizeDiscountCode } from '../utils/discountCode';

interface DiscountOption {
  _id?: string;
  id?: string;
  name?: string;
  code?: string;
  percent?: number | '';
  val?: string | number;
}

interface Props {
  value?: DiscountOption[] | null;
  onChange?: (value: DiscountOption[]) => void;
}

const normalizeDiscountOptions = (
  opts: DiscountOption[] | null = [],
): DiscountOption[] =>
  (opts || []).map((option) => ({
    ...option,
    code: normalizeDiscountCode(option?.code),
  }));

const DiscountsEditor = ({ value = [], onChange }: Props) => {
  const t = useTranslations();

  const [options, setOptions] = useState(() => normalizeDiscountOptions(value));
  const updateOptions = (update: DiscountOption[]) => {
    setOptions(update);
    if (onChange) onChange(update);
  };

  const updateOption = (index: number, option: DiscountOption) => {
    const update = options.map((o, i) => (i === index ? option : o));
    updateOptions(update);
  };
  const addOption = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    updateOptions(
      options.concat({
        id: new ObjectId().toString(),
        name: '',
        code: '',
        percent: '',
        val: '',
      }),
    );
  };
  const removeOption = (e: MouseEvent<HTMLAnchorElement>, index: number) => {
    e.preventDefault();
    updateOptions(options.filter((o, i) => index !== i));
  };

  return (
    <div className="discounts-options flex justify-start items-center flex-wrap">
      {options &&
        options.map((option, index) => (
          <div
            key={option._id || option.id || index}
            className="mr-3 mb-4 card"
          >
            <div className="mb-3">
              <label>{t('discounts_code')}</label>
              <input
                type="text"
                value={option.code}
                placeholder="SPECIAL_PRICE_50"
                className="uppercase"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                onChange={(e) => {
                  e.preventDefault();
                  updateOption(index, {
                    ...option,
                    code: normalizeDiscountCode(e.target.value),
                  });
                }}
              />
            </div>
            <div className="mb-3">
              <label>{t('discounts_ticket_name')}</label>
              <p className="italic text-gray-500 text-xs">
                If set, the discount code will only apply for specific ticket
              </p>
              <input
                type="text"
                value={option.name}
                placeholder="Regular Ticket"
                onChange={(e) => {
                  e.preventDefault();
                  updateOption(index, {
                    ...option,
                    name: e.target.value,
                  });
                }}
              />
            </div>
            <div className="mb-3">
              <label>{t('discounts_percent_discount')}</label>
              <input
                type="Number"
                min="0"
                max="100"
                step="1"
                className="w-32"
                value={
                  option.percent ? Math.round(option.percent * 10000) / 100 : ''
                }
                placeholder="24%"
                onChange={(e) => {
                  e.preventDefault();
                  const val = parseFloat(e.target.value);
                  updateOption(index, {
                    ...option,
                    percent: isNaN(val) ? '' : Math.round(val * 100) / 10000,
                  });
                }}
              />
            </div>
            <div className="mb-3">
              <label>{t('discounts_nominal_discount')}</label>
              <input
                type="Number"
                min="0"
                max="100000"
                step="1"
                className="w-32"
                value={option.val || ''}
                placeholder="24$"
                onChange={(e) => {
                  e.preventDefault();
                  updateOption(index, {
                    ...option,
                    val: e.target.value,
                  });
                }}
              />
            </div>
            <div className="mt-3">
              <a
                href="#"
                className="danger-link"
                onClick={(e) => removeOption(e, index)}
              >
                {t('discounts_remove')}
              </a>
            </div>
          </div>
        ))}
      <div className="flex justify-center items-center">
        <a href="#" className="btn" onClick={(e) => addOption(e)}>
          Add discount code
        </a>
      </div>
    </div>
  );
};

export default DiscountsEditor;
