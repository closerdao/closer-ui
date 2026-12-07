import type { Charge } from '../types/booking';
import { throwApiError, trpc } from './trpc';

type Platform = Record<string, any>;
type DateValue = string | Date;
type OneOf = string | { $in: readonly string[] };

// The `where` shapes closer-ui sends to /charge, /count/charge and /sum/charge/:field.
export type ChargeWhere = {
  date?: { $gte?: DateValue; $lte?: DateValue };
  method?: OneOf;
  status?: OneOf | { $ne: string };
  type?: OneOf | { $nin: readonly string[] } | { $ne: string };
  createdBy?: string;
  saleId?: string;
  linkedObjectType?: string;
  linkedObjectId?: string;
  referredBy?: string;
  productId?: { $in: readonly string[] };
  'meta.productType'?: string;
};

export type ChargeListOptions = {
  limit?: number;
  page?: number;
  sortBy?: string;
  // Unused since the legacy path went; callers still pass them.
  cache?: false;
  encodeWhere?: true;
};

type FilterInput = NonNullable<Parameters<typeof trpc.charge.count.query>[0]>;

const iso = (value: DateValue) =>
  value instanceof Date ? value.toISOString() : value;

const toList = (value: OneOf) =>
  typeof value === 'string' ? [value] : [...value.$in];

const toChargeFilter = (where: ChargeWhere): FilterInput => {
  const filter: FilterInput = {};
  if (where.date) {
    if (where.date.$gte) filter.dateFrom = iso(where.date.$gte);
    if (where.date.$lte) filter.dateTo = iso(where.date.$lte);
  }
  if (where.method) filter.methods = toList(where.method);
  if (where.status) {
    if (typeof where.status === 'object' && '$ne' in where.status) {
      filter.excludeStatuses = [where.status.$ne];
    } else filter.statuses = toList(where.status);
  }
  if (where.type) {
    if (typeof where.type === 'object' && '$nin' in where.type) {
      filter.excludeTypes = [...where.type.$nin];
    } else if (typeof where.type === 'object' && '$ne' in where.type) {
      filter.excludeTypes = [where.type.$ne];
    } else filter.types = toList(where.type);
  }
  if (where.createdBy) filter.createdBy = where.createdBy;
  if (where.saleId) filter.saleId = where.saleId;
  if (where.linkedObjectType) filter.linkedObjectType = where.linkedObjectType;
  if (where.linkedObjectId) filter.linkedObjectId = where.linkedObjectId;
  if (where.referredBy !== undefined) filter.referredBy = where.referredBy;
  if (where.productId) filter.productIds = [...where.productId.$in];
  if (where['meta.productType'] !== undefined) {
    filter.productType = where['meta.productType'];
  }
  return filter;
};

// As the axios response the call sites read `data.results` from.
export const listCharges = async <T = Charge>(
  where: ChargeWhere,
  { limit, page, sortBy }: ChargeListOptions = {},
): Promise<{ data: { results: T[] } }> => {
  const results = await trpc.charge.list
    .query({ ...toChargeFilter(where), limit, page, sortBy })
    .catch(throwApiError);
  return { data: { results: results as unknown as T[] } };
};

// `meta.*` fields are refused.
export const sumCharges = async (
  field: string,
  where: ChargeWhere,
): Promise<{ data: { results: number } }> => {
  const results = await trpc.charge.sum
    .query({ ...toChargeFilter(where), field })
    .catch(throwApiError);
  return { data: { results } };
};

export const countCharges = async (
  where: ChargeWhere,
): Promise<{ data: { results: number } }> => {
  const results = await trpc.charge.count
    .query(toChargeFilter(where))
    .catch(throwApiError);
  return { data: { results } };
};

export const removeCharge = async (id: string): Promise<void> => {
  await trpc.charge.remove.mutate({ id }).catch(throwApiError);
};

// A failed read resolves with nothing, which the callers' empty-list guards expect.
export const fetchStoreCharges = async (
  platform: Platform,
  filter: { where: ChargeWhere; limit?: number },
): Promise<Charge[] | undefined> => {
  const res = await listCharges(filter.where, { limit: filter.limit }).catch(
    () => undefined,
  );
  return res?.data.results;
};

export const fetchAffiliateCharges = async () => {
  return trpc.charge.affiliate.query().catch(throwApiError);
};

export const recordAffiliatePayout = async (userId: string, amount: number) => {
  return trpc.charge.recordPayout
    .mutate({ amount, userId })
    .catch(throwApiError);
};
