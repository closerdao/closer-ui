import { ExpenseTrackingCombinedEntry } from '../../types/expense';
import {
  buildToconlineExpenseData,
  filterCombinedEntriesToExpenseFcToconlineDocuments,
  filterCombinedEntriesToIncomeFrToconlineDocuments,
  getExpenseDocumentDate,
  getRevenueChargeDate,
} from '../expenseTracking.helpers';

// Logged yesterday, but the linked document is dated last month.
const linkedCharge = (
  id: string,
  date: string,
  documentDate: string,
  documentType: string,
): ExpenseTrackingCombinedEntry => ({
  kind: 'charge',
  charge: { _id: id, date },
  toconline: {
    status: 'linked',
    document: { id: 1, date: documentDate, document_type: documentType },
  },
});

describe('expense vs revenue charge dates', () => {
  const entry = linkedCharge('a', '2026-10-29T10:00:00Z', '2026-09-15', 'FR');

  it('expenses show the document date, revenue keeps the charge date', () => {
    if (entry.kind !== 'charge') throw new Error('expected a charge');
    expect(getExpenseDocumentDate(entry.charge, entry.toconline)).toBe(
      '2026-09-15',
    );
    expect(getRevenueChargeDate(entry.charge, entry.toconline)).toBe(
      '2026-10-29T10:00:00Z',
    );
  });

  it('sorts expenses by document date and revenue by charge date', () => {
    const recentDocOldCharge = linkedCharge(
      'b',
      '2026-10-01T10:00:00Z',
      '2026-09-30',
      'FC',
    );
    const oldDocRecentCharge = linkedCharge(
      'c',
      '2026-10-20T10:00:00Z',
      '2026-08-01',
      'FC',
    );
    const ids = (entries: ExpenseTrackingCombinedEntry[]) =>
      entries.map((e) => (e.kind === 'charge' ? e.charge._id : ''));

    expect(
      ids(
        filterCombinedEntriesToExpenseFcToconlineDocuments([
          oldDocRecentCharge,
          recentDocOldCharge,
        ]),
      ),
    ).toEqual(['b', 'c']);
    expect(
      ids(
        filterCombinedEntriesToIncomeFrToconlineDocuments([
          linkedCharge('b', '2026-10-01T10:00:00Z', '2026-09-30', 'FR'),
          linkedCharge('c', '2026-10-20T10:00:00Z', '2026-08-01', 'FR'),
        ]),
      ),
    ).toEqual(['c', 'b']);
  });

  it('an unlinked expense shows and sorts by its receipt date, not the day it was logged', () => {
    const unlinked = (
      id: string,
      date: string,
      documentDate: string,
    ): ExpenseTrackingCombinedEntry => ({
      kind: 'charge',
      charge: { _id: id, date, documentDate },
      toconline: { status: 'none' },
    });
    const receiptOct4 = unlinked(
      'a',
      '2026-10-14T10:00:00Z',
      '2026-10-04T00:00:00Z',
    );
    const receiptOct10 = unlinked(
      'b',
      '2026-10-11T10:00:00Z',
      '2026-10-10T00:00:00Z',
    );
    if (receiptOct4.kind !== 'charge') throw new Error('expected a charge');

    expect(
      getExpenseDocumentDate(receiptOct4.charge, receiptOct4.toconline),
    ).toBe('2026-10-04T00:00:00Z');
    expect(
      filterCombinedEntriesToExpenseFcToconlineDocuments([
        receiptOct4,
        receiptOct10,
      ]).map((e) => (e.kind === 'charge' ? e.charge._id : '')),
    ).toEqual(['b', 'a']);
  });
});

describe('buildToconlineExpenseData', () => {
  const receipt = {
    supplier_business_name: 'Mercearia Central',
    document_date: '2026-11-02',
    items: [{ description: 'Ovos', item_total: 3, vat_percentage: 6 }],
    vat_summary: [
      {
        vat_percentage: 6,
        description: 'Ovos',
        total_with_vat: 3,
        tax_code: 'RED',
      },
    ],
    receipt_total: 3,
  };

  it('sends the supplier NIF and invoice number trimmed when filled', () => {
    const payload = buildToconlineExpenseData(
      {
        ...receipt,
        supplier_tax_registration_number: ' 123456789 ',
        external_reference: ' FS 1A/12345 ',
      },
      'EUR',
    );
    expect(payload).toMatchObject({
      document_type: 'FC',
      currency_iso_code: 'EUR',
      supplier_tax_registration_number: '123456789',
      external_reference: 'FS 1A/12345',
    });
  });

  it('sends a supplier NIF the parser returned as a number', () => {
    const payload = buildToconlineExpenseData(
      {
        ...receipt,
        supplier_tax_registration_number: 123456789 as unknown as string,
      },
      'EUR',
    );
    expect(payload.supplier_tax_registration_number).toBe('123456789');
  });

  it('omits the supplier NIF and invoice number when blank or missing', () => {
    const blank = buildToconlineExpenseData(
      {
        ...receipt,
        supplier_tax_registration_number: '   ',
        external_reference: '',
      },
      'EUR',
    );
    const missing = buildToconlineExpenseData(receipt, 'EUR');
    for (const payload of [blank, missing]) {
      expect(payload).not.toHaveProperty('supplier_tax_registration_number');
      expect(payload).not.toHaveProperty('external_reference');
      expect(payload.supplier_business_name).toBe('Mercearia Central');
    }
  });
});
