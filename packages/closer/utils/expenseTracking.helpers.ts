import dayjs from 'dayjs';

import {
  ExpenseReceiptData,
  ExpenseTrackingChargeRow,
  ExpenseTrackingCombinedEntry,
  ExpenseTrackingToconlineLink,
  ToconlineDocument,
} from '../types/expense';

export type ToconlineRowUiState =
  | { kind: 'na' }
  | { kind: 'linked'; doc: ToconlineDocument }
  | { kind: 'pending' };

export const toconlineLinkToRowUiState = (
  link: ExpenseTrackingToconlineLink,
): ToconlineRowUiState => {
  if (link.status === 'none') {
    return { kind: 'na' };
  }
  if (link.status === 'linked') {
    return { kind: 'linked', doc: link.document };
  }
  return { kind: 'pending' };
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const normalizeToconlineLink = (
  raw: unknown,
): ExpenseTrackingToconlineLink | null => {
  if (!isRecord(raw)) return null;
  const status = raw.status;
  if (status === 'none') {
    return { status: 'none' };
  }
  if (status === 'linked' && isRecord(raw.document)) {
    return {
      status: 'linked',
      document: raw.document as unknown as ToconlineDocument,
    };
  }
  if (status === 'pending') {
    const idRaw = raw.toconlineDocumentId;
    const n = Number(idRaw);
    if (Number.isFinite(n) && n >= 1) {
      return { status: 'pending', toconlineDocumentId: n };
    }
  }
  return null;
};

const normalizeCombinedEntry = (
  raw: unknown,
): ExpenseTrackingCombinedEntry | null => {
  if (!isRecord(raw)) return null;
  const kind = raw.kind;
  if (kind === 'charge' && isRecord(raw.charge)) {
    // If toconline is missing or invalid, we default to status: 'none'
    // instead of dropping the entire charge.
    const toconline = normalizeToconlineLink(raw.toconline) ?? {
      status: 'none',
    };
    return {
      kind: 'charge',
      charge: raw.charge as unknown as ExpenseTrackingChargeRow,
      toconline,
    };
  }
  if (
    (kind === 'toconline_orphan' ||
      kind === 'toconlineOrphan' ||
      kind === 'toconline_only') &&
    isRecord(raw.document)
  ) {
    return {
      kind: 'toconline_orphan',
      document: raw.document as unknown as ToconlineDocument,
    };
  }
  return null;
};

const coerceUnknownToEpochMs = (value: unknown): number | null => {
  if (value == null || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000;
  }
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (isRecord(value) && typeof value.$date === 'string') {
    return coerceUnknownToEpochMs(value.$date);
  }
  if (typeof value === 'string') {
    const d = dayjs(value);
    if (d.isValid()) return d.valueOf();
    const t = Date.parse(value);
    return Number.isNaN(t) ? null : t;
  }
  return null;
};

const mongoObjectIdStringToEpochMs = (id: unknown): number | null => {
  let idStr = '';
  if (typeof id === 'string') {
    idStr = id;
  } else if (isRecord(id) && typeof id.$oid === 'string') {
    idStr = id.$oid;
  }

  if (!idStr || idStr.length !== 24) return null;
  if (!/^[a-f0-9]{24}$/i.test(idStr)) return null;
  const seconds = parseInt(idStr.slice(0, 8), 16);
  return Number.isFinite(seconds) ? seconds * 1000 : null;
};

// Expenses go by the date printed on the document; revenue keeps the charge date.
type CombinedEntryDateOptions = { byDocumentDate?: boolean };

const getChargeRowEpochMs = (
  charge: ExpenseTrackingChargeRow,
  toconline: ExpenseTrackingToconlineLink,
  { byDocumentDate = false }: CombinedEntryDateOptions = {},
): number => {
  const linkedDocumentDate =
    toconline.status === 'linked' ? toconline.document.date : undefined;
  const candidates: unknown[] = byDocumentDate
    ? [
        linkedDocumentDate,
        charge.meta?.toconlineData?.document_date,
        charge.documentDate,
        charge.date,
        charge.created,
      ]
    : [
        charge.date,
        linkedDocumentDate,
        charge.meta?.toconlineData?.document_date,
        charge.created,
      ];

  for (const v of candidates) {
    const ms = coerceUnknownToEpochMs(v);
    if (ms != null) return ms;
  }
  const fromId = mongoObjectIdStringToEpochMs(charge._id);
  if (fromId != null) return fromId;
  return 0;
};

export const getExpenseDocumentDate = (
  charge: ExpenseTrackingChargeRow,
  toconline: ExpenseTrackingToconlineLink,
): string | undefined => {
  // charge.date is the day the expense was logged; the receipt's date is documentDate.
  if (toconline.status === 'linked' && toconline.document.date) {
    return toconline.document.date;
  }
  return (
    charge.meta?.toconlineData?.document_date ||
    charge.documentDate ||
    charge.date
  );
};

export const getRevenueChargeDate = (
  charge: ExpenseTrackingChargeRow,
  toconline: ExpenseTrackingToconlineLink,
): string | undefined => {
  if (charge.date) {
    return charge.date;
  }
  if (toconline.status === 'linked') {
    return toconline.document.date;
  }
  return charge.meta?.toconlineData?.document_date;
};

export const getCombinedEntryRowKey = (
  entry: ExpenseTrackingCombinedEntry,
): string => {
  if (entry.kind === 'charge') {
    return entry.charge._id;
  }
  const id = entry.document.id;
  if (id != null && Number.isFinite(Number(id))) {
    return `toconline-orphan-${String(id)}`;
  }
  const oid = entry.document._id;
  if (oid && typeof oid === 'object' && '$oid' in oid) {
    return `toconline-orphan-${String((oid as { $oid: string }).$oid)}`;
  }
  return `toconline-orphan-${String(oid ?? '')}`;
};

export const getCombinedEntryDateSortMs = (
  entry: ExpenseTrackingCombinedEntry,
  options: CombinedEntryDateOptions = {},
): number => {
  if (entry.kind === 'charge') {
    return getChargeRowEpochMs(entry.charge, entry.toconline, options);
  }
  const doc = entry.document;
  const oidStr =
    typeof doc._id === 'string'
      ? doc._id
      : doc._id &&
          typeof doc._id === 'object' &&
          '$oid' in doc._id &&
          typeof (doc._id as { $oid: string }).$oid === 'string'
        ? (doc._id as { $oid: string }).$oid
        : undefined;
  const fromDoc =
    coerceUnknownToEpochMs(doc.date) ?? mongoObjectIdStringToEpochMs(oidStr);
  return fromDoc ?? 0;
};

export const sortCombinedExpenseEntriesByDateDesc = (
  entries: ExpenseTrackingCombinedEntry[],
  options: CombinedEntryDateOptions = {},
): ExpenseTrackingCombinedEntry[] => {
  return [...entries].sort((a, b) => {
    const mb = getCombinedEntryDateSortMs(b, options);
    const ma = getCombinedEntryDateSortMs(a, options);
    if (mb !== ma) return mb - ma;
    return getCombinedEntryRowKey(b).localeCompare(getCombinedEntryRowKey(a));
  });
};

export type ExpenseTrackingDateBy = 'added' | 'document';

export const parseExpenseTrackingDateBy = (
  value: unknown,
): ExpenseTrackingDateBy => (value === 'document' ? 'document' : 'added');

// Orphan Toconline documents were never logged here, so they keep their document date.
export const sortCombinedExpenseEntriesByDateAddedDesc = (
  entries: ExpenseTrackingCombinedEntry[],
): ExpenseTrackingCombinedEntry[] => {
  const addedMs = (entry: ExpenseTrackingCombinedEntry) =>
    entry.kind === 'charge'
      ? (coerceUnknownToEpochMs(entry.charge.created) ??
        mongoObjectIdStringToEpochMs(entry.charge._id) ??
        0)
      : getCombinedEntryDateSortMs(entry);
  return [...entries].sort((a, b) => {
    const mb = addedMs(b);
    const ma = addedMs(a);
    if (mb !== ma) return mb - ma;
    return getCombinedEntryRowKey(b).localeCompare(getCombinedEntryRowKey(a));
  });
};

export const EXPENSE_TRACKING_TOCONLINE_DOCUMENT_TYPE = 'FC' as const;

const isExpenseFcToconlineDocument = (doc: ToconlineDocument): boolean =>
  doc.document_type === EXPENSE_TRACKING_TOCONLINE_DOCUMENT_TYPE;

export const filterCombinedEntriesToExpenseFcToconlineDocuments = (
  entries: ExpenseTrackingCombinedEntry[],
): ExpenseTrackingCombinedEntry[] => {
  const out: ExpenseTrackingCombinedEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === 'toconline_orphan') {
      if (isExpenseFcToconlineDocument(entry.document)) {
        out.push(entry);
      }
      continue;
    }
    if (entry.toconline.status === 'linked') {
      const dt = entry.toconline.document.document_type;
      if (
        typeof dt === 'string' &&
        dt !== EXPENSE_TRACKING_TOCONLINE_DOCUMENT_TYPE
      ) {
        out.push({
          kind: 'charge',
          charge: entry.charge,
          toconline: { status: 'none' },
        });
        continue;
      }
    }
    out.push(entry);
  }
  return sortCombinedExpenseEntriesByDateDesc(out, { byDocumentDate: true });
};

export const INCOME_TRACKING_TOCONLINE_DOCUMENT_TYPE = 'FR' as const;

export const filterCombinedEntriesToIncomeFrToconlineDocuments = (
  entries: ExpenseTrackingCombinedEntry[],
): ExpenseTrackingCombinedEntry[] => {
  const out: ExpenseTrackingCombinedEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === 'toconline_orphan') {
      if (
        entry.document.document_type === INCOME_TRACKING_TOCONLINE_DOCUMENT_TYPE
      ) {
        out.push(entry);
      }
      continue;
    }
    if (entry.toconline.status === 'linked') {
      const dt = entry.toconline.document.document_type;
      if (
        typeof dt === 'string' &&
        dt !== INCOME_TRACKING_TOCONLINE_DOCUMENT_TYPE
      ) {
        out.push({
          kind: 'charge',
          charge: entry.charge,
          toconline: { status: 'none' },
        });
        continue;
      }
    }
    out.push(entry);
  }
  return sortCombinedExpenseEntriesByDateDesc(out);
};

export const parseExpenseTrackingCombinedEntriesPayload = (
  payload: unknown,
): { entries: ExpenseTrackingCombinedEntry[]; total: number } => {
  if (!isRecord(payload)) {
    return { entries: [], total: 0 };
  }
  const resultsBlock = isRecord(payload.results)
    ? payload.results
    : isRecord(payload.data)
      ? payload.data
      : payload;
  const entriesRaw = resultsBlock.entries;
  const totalRaw = resultsBlock.total;
  const total =
    typeof totalRaw === 'number' && !Number.isNaN(totalRaw)
      ? totalRaw
      : Number(totalRaw) || 0;
  if (!Array.isArray(entriesRaw)) {
    return { entries: [], total };
  }
  const entries: ExpenseTrackingCombinedEntry[] = [];
  for (const item of entriesRaw) {
    const normalized = normalizeCombinedEntry(item);
    if (normalized) entries.push(normalized);
  }
  return {
    entries: sortCombinedExpenseEntriesByDateDesc(entries),
    total,
  };
};

// The receipt parser's output is unchecked JSON, so an all-digit value can arrive as a number.
const trimmedOrUndefined = (value?: string | number): string | undefined =>
  (value == null ? '' : String(value).trim()) || undefined;

export const buildToconlineExpenseData = (
  receipt: ExpenseReceiptData,
  currency: string,
) => {
  const supplierTaxNumber = trimmedOrUndefined(
    receipt.supplier_tax_registration_number,
  );
  const externalReference = trimmedOrUndefined(receipt.external_reference);
  return {
    document_type: EXPENSE_TRACKING_TOCONLINE_DOCUMENT_TYPE,
    ...(receipt.tax_exemption_reason_id && {
      tax_exemption_reason_id: receipt.tax_exemption_reason_id,
    }),
    ...(currency && { currency_iso_code: currency }),
    supplier_business_name: receipt.supplier_business_name,
    ...(receipt.supplier_address_detail && {
      supplier_address_detail: receipt.supplier_address_detail,
    }),
    ...(receipt.supplier_country && {
      supplier_country: receipt.supplier_country,
    }),
    ...(supplierTaxNumber && {
      supplier_tax_registration_number: supplierTaxNumber,
    }),
    ...(externalReference && { external_reference: externalReference }),
    document_date: receipt.document_date,
    lines: receipt.vat_summary.map((summary) => ({
      description: summary?.description || '',
      quantity: 1,
      unit_price: Number(summary?.total_with_vat),
      tax_percentage: Number(summary?.vat_percentage),
      tax_code:
        summary?.tax_code ||
        (summary?.vat_percentage === 0
          ? 'ISE'
          : summary?.vat_percentage === 6
            ? 'RED'
            : summary?.vat_percentage === 13
              ? 'INT'
              : 'NOR'),
    })),
  };
};
