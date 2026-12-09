import { useState } from 'react';

import { useTranslations } from 'next-intl';
import objectPath from 'object-path';

import {
  CURRENCIES_WITH_LABELS,
  FIELD_CONTROL_CLASS,
  FIELD_LABEL_CLASS,
  FIELD_SELECT_CARET_STYLE,
  FIELD_SELECT_CLASS,
} from '../constants';
import CancellationPolicyEditor from './CancellationPolicyEditor';
import Checkbox from './Checkbox';
import DiscountsEditor from './DiscountsEditor';
import FieldsEditor from './FieldsEditor';
import LearnEditor from './LearnEditor';
import PhotoEditor from './PhotoEditor';
import PhotosEditor from './PhotosEditor';
import PriceEditor from './PriceEditor';
import RichTextEditor from './RichTextEditor';
import Switch from './Switch';
import Tag from './Tag';
import TicketOptionsEditor from './TicketOptionsEditor';

const TOKEN_PRICE_FIELDS = ['tokenPrice', 'tokenHourlyPrice'];
const FIAT_PRICE_FIELDS = ['fiatPrice', 'fiatHourlyPrice'];

/**
 * The shared field renderer for EditModel-style forms. Everything except the
 * data/update pair is optional, so callers only pass what a field needs.
 */
const controlClassName = FIELD_CONTROL_CLASS;

const selectClassName = FIELD_SELECT_CLASS;

interface SelectOption {
  value: string;
  label: string;
}

// `select` fields carry value/label pairs, `multi-select` fields plain strings.
type FieldOptions = SelectOption[] | string[];

interface Props {
  data: object;
  update: (
    name: string,
    value: unknown,
    tag?: string,
    action?: 'DELETE',
  ) => void;
  className?: string;
  label?: string;
  placeholder?: string;
  name: string;
  type?: string;
  required?: boolean;
  options?: FieldOptions;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  headingKey?: string;
  messageKey?: string;
  dynamicField?: { name?: string; options?: FieldOptions } | null;
  isPrimaryField?: boolean;
  isSecondary?: boolean;
  currencyConfig?: { tokenCur?: string; fiatCur?: string } | null;
  error?: string;
  hint?: string;
  isDisabled?: boolean;
}

const FormField = ({
  data,
  update,
  className,
  label,
  placeholder,
  name,
  type,
  required = false,
  options,
  min,
  max,
  step,
  headingKey,
  messageKey,
  dynamicField = null,
  isPrimaryField = false,
  isSecondary = false,
  currencyConfig = null,
  error = '',
  hint = '',
  isDisabled = false,
}: Props) => {
  const fixedCurrency =
    type === 'currency' &&
    currencyConfig &&
    (TOKEN_PRICE_FIELDS.includes(name)
      ? currencyConfig.tokenCur
      : FIAT_PRICE_FIELDS.includes(name)
        ? currencyConfig.fiatCur
        : null);
  const t = useTranslations();
  const isTokenPrice = type === 'currency' && TOKEN_PRICE_FIELDS.includes(name);
  const storedTokenCur = isTokenPrice && objectPath.get(data, name)?.cur;
  const priceHint =
    fixedCurrency && storedTokenCur && storedTokenCur !== fixedCurrency
      ? t('listing_edit_token_price_stored_currency', {
          stored: storedTokenCur,
          token: fixedCurrency,
        })
      : hint;

  const [addTag, setAddTag] = useState('');

  // A record saved before the field existed — or one that simply never had a
  // value set — has no array here at all, so read it as an empty selection.
  const getSelectedValues = () => {
    const value = objectPath.get(data, name);
    return Array.isArray(value) ? value : [];
  };

  const handleCheckboxChange = (optionValue: string) => {
    const selected = getSelectedValues();
    if (selected.includes(optionValue)) {
      update(
        name,
        selected.filter((value) => value !== optionValue),
      );
    } else {
      update(name, [...selected, optionValue]);
    }
  };

  const labelClass = `${FIELD_LABEL_CLASS} mb-1.5`;
  const fieldWrapperClass = isSecondary ? 'mb-4' : 'mb-5';

  return (
    <div
      className={`form-field w-full ${fieldWrapperClass} form-type-${type}`}
      key={name}
    >
      {name !== 'start' &&
        name !== 'end' &&
        type !== 'note' &&
        type !== 'switch' && (
          <label className={labelClass}>
            {label} {required && <span className="text-red-500">*</span>}
          </label>
        )}

      {
        <>
          {type === 'note' && headingKey && messageKey && (
            <div className="border-t border-gray-100 pt-5 mt-1 space-y-2">
              <p className="text-[11px] uppercase tracking-[0.12em] text-gray-400 font-medium">
                {t(headingKey)}
              </p>
              <p className="text-sm text-gray-600 leading-relaxed">
                {t(messageKey)}
              </p>
            </div>
          )}
          {(
            ['text', 'email', 'phone', 'hidden', 'number', 'date'] as (
              string | undefined
            )[]
          ).includes(type) && (
            <input
              type={type}
              step={step || 1}
              value={objectPath.get(data, name) ?? ''}
              placeholder={placeholder}
              min={min}
              max={max}
              className={`${controlClassName} ${isSecondary ? 'text-sm py-2' : ''} ${className || ''}`}
              onChange={(e) => update(name, e.target.value)}
              required={required}
              disabled={isDisabled}
              aria-invalid={error ? 'true' : undefined}
            />
          )}
          {type === 'longtext' && (
            <div
              className={
                isPrimaryField ? 'rich-text-editor-large min-h-[320px]' : ''
              }
            >
              <RichTextEditor
                value={objectPath.get(data, name)}
                placeholder={placeholder}
                onChange={(value) => update(name, value)}
              />
            </div>
          )}
          {type === 'textarea' && (
            <textarea
              value={objectPath.get(data, name) || ''}
              placeholder={placeholder}
              rows={4}
              className={`${controlClassName} resize-y min-h-[96px] ${className || ''}`}
              onChange={(e) => update(name, e.target.value)}
              required={required}
              disabled={isDisabled}
              aria-invalid={error ? 'true' : undefined}
            />
          )}
          {type === 'currency' && (
            <PriceEditor
              value={objectPath.get(data, name)}
              onChange={(value) => update(name, value)}
              placeholder={placeholder}
              required={required}
              fixedCurrency={fixedCurrency}
              keepStoredCurrency={isTokenPrice}
            />
          )}
          {type === 'photos' && (
            <PhotosEditor
              value={objectPath.get(data, name)}
              onChange={(value) => update(name, value)}
              required={required}
            />
          )}
          {type === 'photo' && (
            <PhotoEditor
              value={objectPath.get(data, name)}
              onChange={(value) => update(name, value)}
              required={required}
            />
          )}
          {type === 'currencies' && (
            <div className="currencies-group flex flex-col gap-3">
              {(objectPath.get(data, name) || []).map(
                (currencyGroup: unknown, index: number) => (
                  <div
                    className="currency-group flex flex-wrap items-center gap-2"
                    key={`${name}.${index}.cur`}
                  >
                    <select
                      // Bug: reads `cur` off the array, not this entry, so it is always undefined.
                      value={objectPath.get(data, name)?.cur}
                      className={`${selectClassName} max-w-[200px]`}
                      onChange={(e) =>
                        update(`${name}.${index}.cur`, e.target.value)
                      }
                    >
                      {CURRENCIES_WITH_LABELS.map((opt) => (
                        <option value={opt.value} key={opt.value}>
                          {opt.symbol} - {opt.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type={type}
                      value={objectPath.get(data, name)[index]?.val || ''}
                      placeholder={placeholder}
                      className={`${controlClassName} max-w-[160px]`}
                      onChange={(e) =>
                        update(`${name}.${index}.val`, e.target.value)
                      }
                      required={required}
                    />
                    {index > 0 && (
                      <a
                        href="#"
                        className="text-sm text-gray-500 hover:text-gray-800 underline underline-offset-2"
                        onClick={(e) => {
                          e.preventDefault();
                          update(
                            name,
                            (objectPath.get(data, name) || []).filter(
                              (c: unknown, i: number) => i !== index,
                            ),
                          );
                        }}
                      >
                        {t('form_field_remove_currency')}
                      </a>
                    )}
                  </div>
                ),
              )}
              <a
                href="#"
                className="text-sm font-medium text-accent hover:text-accent-dark"
                onClick={(e) => {
                  e.preventDefault();
                  update(
                    name,
                    (objectPath.get(data, name) || []).concat(
                      CURRENCIES_WITH_LABELS[0],
                    ),
                  );
                }}
              >
                {t('form_field_add_currency')}
              </a>
            </div>
          )}
          {type === 'select' && (
            <>
              <select
                value={objectPath.get(data, name) ?? ''}
                onChange={(e) => update(name, e.target.value)}
                className={`${selectClassName} ${className || ''}`}
                disabled={isDisabled}
                style={FIELD_SELECT_CARET_STYLE}
              >
                {(
                  (dynamicField?.name === name
                    ? dynamicField?.options
                    : options) as SelectOption[] | undefined
                )?.map((opt) => (
                  <option value={opt.value} key={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </>
          )}
          {type === 'multi-select' && (
            <div className="flex flex-wrap gap-3 my-2">
              {(
                (dynamicField?.name === name
                  ? dynamicField?.options
                  : options) as string[] | undefined
              )?.map((option) => (
                <Checkbox
                  key={option}
                  onChange={() => handleCheckboxChange(option)}
                  checked={getSelectedValues().includes(option)}
                  className="mb-0"
                >
                  {option}
                </Checkbox>
              ))}
            </div>
          )}

          {type === 'switch' && (
            <Switch
              name={name}
              className={className}
              label={label}
              disabled={isDisabled}
              onChange={(checked: boolean) => update(name, checked)}
              checked={!!objectPath.get(data, name)}
            />
          )}
          {type === 'tags' && (
            <div className={`${className || ''} space-x-1`}>
              {objectPath.get(data, name) &&
                objectPath.get(data, name).map((tag: string) => (
                  <Tag
                    key={tag}
                    color="blue"
                    remove={() => {
                      update(
                        name,
                        objectPath
                          .get(data, name)
                          .filter((el: string) => el !== tag),
                        tag,
                        'DELETE',
                      );
                    }}
                  >
                    {tag}
                  </Tag>
                ))}
              <input
                type="text"
                className={`${controlClassName} mt-2`}
                placeholder={placeholder || 'Add tag'}
                value={addTag}
                title="Press enter to add"
                onKeyPress={(e) => {
                  if (e.which === 13) {
                    e.preventDefault();
                    e.stopPropagation();
                    update(
                      name,
                      (objectPath.get(data, name) || []).concat(addTag),
                    );
                    setAddTag('');
                  }
                }}
                onChange={(e) => setAddTag(e.target.value)}
              />
            </div>
          )}
          {type === 'ticketOptions' && (
            <TicketOptionsEditor
              value={objectPath.get(data, name)}
              onChange={(value: unknown) => update(name, value)}
              fixedCurrency={currencyConfig?.fiatCur ?? null}
            />
          )}
          {type === 'learnEditor' && (
            <LearnEditor
              value={objectPath.get(data, name)}
              onChange={(value) => update(name, value)}
            />
          )}
          {type === 'discounts' && (
            <DiscountsEditor
              value={objectPath.get(data, name)}
              onChange={(value: unknown) => update(name, value)}
            />
          )}
          {type === 'cancellationPolicy' && (
            <CancellationPolicyEditor
              value={objectPath.get(data, name)}
              onChange={(value) => update(name, value)}
            />
          )}
          {type === 'fields' && (
            <FieldsEditor
              value={objectPath.get(data, name)}
              onChange={(value) => update(name, value)}
            />
          )}
          {priceHint && !error && (
            <p className="text-xs text-gray-400 mt-1">{priceHint}</p>
          )}
          {error && <p className="text-error text-sm mt-1">{error}</p>}
        </>
      }
    </div>
  );
};

export default FormField;
