import { configDescription } from '../config';
import { Config } from '../types';

export const getReserveTokenDisplay = (config: any): string =>
  config?.token?.reserveToken ?? config?.web3?.reserveToken ?? 'cEUR';

export const getGasTokenDisplay = (config: any): string =>
  config?.token?.gasToken ?? config?.web3?.gasToken ?? 'CELO';

export const getEnabledConfigs = (configs: any, allConfigs: string[]) => {
  const enabledConfigs = allConfigs.filter((configName) => {
    const isConfigDefined = configs.some((config: any) => {
      return config.slug === configName;
    });
    const isConfigEnabled = configs.some((config: any) => {
      return config.slug === configName && config.value?.enabled;
    });
    const isDefaultEnabled =
      configDescription.find((config) => config.slug === configName)?.value
        ?.enabled?.default ?? false;
    const isEnabled = (!isConfigDefined && isDefaultEnabled) || isConfigEnabled;

    return isEnabled;
  });
  return enabledConfigs;
};

/**
 * Describes the `elements` arrays across configs so the config form can build
 * per-index validation rules (`price-0`, `price-1`, …).
 *
 * Stored configs can hold an `elements` key that is an empty array, or that
 * holds non-object entries, once an admin removes every element. `[]` is
 * truthy, so a naive truthiness filter lets it through and `elements[0]` is
 * `undefined` — reading keys off that throws during render and takes the whole
 * config page down. Skip anything that cannot describe a shape.
 */
export const getArrayConfigsSchema = (
  configs: { value?: Record<string, any> }[],
): { len: number; names: string[] }[] =>
  (configs || []).flatMap((config) => {
    const elements = config?.value?.elements;
    if (!Array.isArray(elements)) {
      return [];
    }
    const firstElement = elements[0];
    if (!firstElement || typeof firstElement !== 'object') {
      return [];
    }
    return [{ len: elements.length, names: Object.keys(firstElement) }];
  });

export const getPreparedInputValue = (value: string) => {
  if (value === '') {
    return '';
  }
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  // Handle JSON arrays (for multiselect values)
  if (value.startsWith('[') && value.endsWith(']')) {
    try {
      return JSON.parse(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

/**
 * The `token` config was called `web3`, and financed down-payment terms used
 * to live on `citizenship`. Stored config documents still carry the old
 * slugs, so read through to them: anything explicitly set on a `token`
 * document still wins. The old flat `tokenPriceModifierPercent` markup is no
 * longer used for financed quotes (carrying cost is `financingAprPercent`).
 */
export const getLegacyTokenConfigValue = (
  apiBySlug: Record<string, Record<string, any>>,
): Record<string, any> => {
  const legacyCitizenship = apiBySlug['citizenship'];

  const inherited: Record<string, any> = { ...(apiBySlug['web3'] || {}) };
  if (legacyCitizenship && 'downPaymentPercent' in legacyCitizenship) {
    inherited.downPaymentPercent = legacyCitizenship.downPaymentPercent;
  }

  return inherited;
};

export const buildMergedConfig = (
  apiConfigs: Array<{ slug: string; value?: Record<string, any> }>,
): Record<string, Record<string, any>> => {
  const apiBySlug: Record<string, Record<string, any>> = {};
  (apiConfigs || []).forEach((c) => {
    apiBySlug[c.slug] = c.value || {};
  });
  const legacyToken = getLegacyTokenConfigValue(apiBySlug);
  const result: Record<string, Record<string, any>> = {};
  configDescription.forEach((desc) => {
    const slug = desc.slug;
    const defaults = getDefaultConfigValue(slug, configDescription);
    result[slug] = Object.assign(
      {},
      defaults,
      slug === 'token' ? legacyToken : {},
      apiBySlug[slug] || {},
    );
  });
  Object.keys(apiBySlug).forEach((slug) => {
    if (!result[slug]) result[slug] = apiBySlug[slug];
  });

  const rawPayment = apiBySlug['payment'] ?? {};
  const mergedBooking = result['booking'];
  if (
    result.payment &&
    mergedBooking?.utilityFiatCur &&
    !('fiatCur' in rawPayment) &&
    !('utilityFiatCur' in rawPayment)
  ) {
    const cur = String(mergedBooking.utilityFiatCur);
    result.payment = { ...result.payment, fiatCur: cur, utilityFiatCur: cur };
  }

  return result;
};

export function mergePaymentValueWithBookingCurrencyFallback(
  payment: Record<string, unknown> | null | undefined,
  booking: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null | undefined {
  if (!payment) {
    return payment === null ? null : undefined;
  }
  if (
    Object.prototype.hasOwnProperty.call(payment, 'fiatCur') ||
    Object.prototype.hasOwnProperty.call(payment, 'utilityFiatCur')
  ) {
    return payment;
  }
  const cur = booking?.utilityFiatCur;
  if (cur == null || cur === '') {
    return payment;
  }
  const curStr = String(cur);
  return { ...payment, fiatCur: curStr, utilityFiatCur: curStr };
}

/**
 * A schema field without an explicit `default` gets a neutral "type zero"
 * instead of `undefined`: text-like fields become `''`, numbers `0`, booleans
 * `false`, lists `[]`, maps `{}`. This is what lets identity/branding fields
 * omit their defaults (see #946) — a village that has saved nothing renders
 * blank rather than inheriting another village's name, address or payment
 * details.
 */
export const synthesizeTypeZeroDefault = (type: unknown): any => {
  if (Array.isArray(type)) return [];
  switch (type) {
    case 'number':
      return 0;
    case 'boolean':
      return false;
    case 'vat-by-product-type':
      return {};
    case 'multiselect':
      return [];
    default:
      // text, long-text, select, image, time, readonly-text, …
      return '';
  }
};

export const getDefaultConfigValue = (
  slug: string,
  configDescriptions: any[],
): Record<string, any> => {
  const categoryDefaultConfig = configDescriptions.find(
    (c: any) => c?.slug === slug,
  );
  if (!categoryDefaultConfig?.value) return {};
  const configOutput: Record<string, any> = {};
  for (const key in categoryDefaultConfig.value) {
    const def = categoryDefaultConfig.value[key];
    const defaultConfigData = def.type;
    const isArray = Array.isArray(defaultConfigData);
    if (isArray) {
      const defaultArray = def.default;
      const isPrimitiveArray =
        defaultConfigData.length === 1 &&
        (defaultConfigData[0] === 'text' ||
          defaultConfigData[0] === 'number' ||
          defaultConfigData[0] === 'boolean');
      if (isPrimitiveArray) {
        configOutput[key] = Array.isArray(defaultArray)
          ? [...defaultArray]
          : [];
      } else {
        configOutput[key] = Array.isArray(defaultArray)
          ? defaultArray.map((el: any) =>
              typeof el === 'object' && el !== null ? { ...el } : el,
            )
          : [];
      }
    } else {
      configOutput[key] =
        def.default !== undefined
          ? def.default
          : synthesizeTypeZeroDefault(defaultConfigData);
    }
  }
  return configOutput;
};

export const prepareConfigs = (
  myConfigs: Config[],
  configDescriptions: any,
): Array<{ slug: string; value: Record<string, any> }> => {
  const apiBySlug: Record<string, Record<string, any>> = {};
  (myConfigs || []).forEach((c) => {
    apiBySlug[c.slug] = (c.value as Record<string, any>) || {};
  });
  const legacyToken = getLegacyTokenConfigValue(apiBySlug);

  return configDescriptions.map((desc: any) => {
    const slug = desc.slug;
    const defaults = getDefaultConfigValue(slug, configDescriptions);
    const apiValue = apiBySlug[slug] || {};
    return {
      slug,
      value: Object.assign(
        {},
        defaults,
        slug === 'token' ? legacyToken : {},
        apiValue,
      ),
    };
  });
};

export const getUpdatedArray = (
  value: any,
  index: null | number = null,
  name: string,
  inputValue: string | number | boolean,
) => {
  const strippedName = name.replace(/-?\d+$/, '');

  const updatedArray = value.map(
    (item: Record<string, unknown>, idx: number) => {
      if (idx !== index) {
        return item;
      }
      const nextItem: Record<string, unknown> = {
        ...item,
        [strippedName]: inputValue,
      };
      if (strippedName === 'billingPeriod') {
        const period = String(inputValue || '')
          .trim()
          .toLowerCase();
        if (period === 'year' || period === 'yearly') {
          nextItem.firstMonthFree = false;
        }
      }
      return nextItem;
    },
  );
  return updatedArray;
};

/**
 * `config_label_*` messages are generated from the config.ts schema, but the
 * rendered keys come from the stored config document, which can also hold
 * legacy or hand-added fields. Fall back to a readable version of the key
 * instead of blowing up the whole page.
 */
export const humanizeConfigKey = (key: string): string =>
  key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (char) => char.toUpperCase());

/**
 * A `configLabel(key)` bound to a translation function. Every surface that
 * renders config fields shares the ~200 generated `config_label_*` messages
 * this way, so a field is named the same in the admin form and in
 * `/first-steps`.
 */
export const makeConfigLabel =
  (t: { (key: string): string; has?: (key: string) => boolean }) =>
  (key: string): string =>
    t.has?.(`config_label_${key}`)
      ? t(`config_label_${key}`)
      : humanizeConfigKey(key);

/**
 * Write one config group and refresh it from the API.
 *
 * A config document may not exist yet on a fresh instance, so this upserts:
 * `patch` when the slug is already stored, `post` when it is not. That is the
 * shape `pages/admin/config.tsx` has always used and the only one proven
 * against both cases — `platform.config.put` is used elsewhere but relies on
 * the API upserting, which is not something this repo can verify.
 */
export const saveConfigSection = async (
  platform: any,
  slug: string,
  value: Record<string, any>,
): Promise<void> => {
  const stored = platform.config.find();
  const exists = (stored?.toJS?.() ?? []).some(
    (config: any) => config?.slug === slug,
  );

  if (exists) {
    await platform.config.patch(slug, { slug, value });
  } else {
    await platform.config.post({ slug, value });
  }

  await platform.config.getOne(slug, { force: true });
};

// The API takes config writes from admins only, whatever page access the RBAC config grants.
export const canEditPlatformConfig = (
  user?: { roles?: string[] } | null,
): boolean => Boolean(user?.roles?.includes('admin'));

// Mirrors the roles the API's deploy.trigger accepts.
export const canTriggerDeploy = (user?: { roles?: string[] } | null): boolean =>
  Boolean(user?.roles?.some((role) => role === 'team' || role === 'admin'));
