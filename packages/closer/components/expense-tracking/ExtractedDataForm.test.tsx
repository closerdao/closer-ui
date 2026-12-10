import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import messagesEn from '../../locales/base-en.json';
import type { ExpenseReceiptData } from '../../types/expense';
import ExtractedDataForm from './ExtractedDataForm';

const receipt: ExpenseReceiptData = {
  supplier_business_name: 'Mercearia Central',
  supplier_tax_registration_number: '503504564',
  external_reference: 'FS 1A/12345',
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

const renderForm = () => {
  const onSupplierTaxNumberChange = jest.fn();
  const onExternalReferenceChange = jest.fn();
  const noop = jest.fn();
  render(
    <NextIntlClientProvider locale="en" messages={messagesEn}>
      <ExtractedDataForm
        editableData={receipt}
        description=""
        category=""
        comment=""
        currency="EUR"
        fieldErrors={{}}
        hasAttemptedSubmit={false}
        validationErrors={[]}
        loading={false}
        hasLoggedExpense={false}
        uploadedDocumentUrl={null}
        onSupplierChange={noop}
        onSupplierTaxNumberChange={onSupplierTaxNumberChange}
        onExternalReferenceChange={onExternalReferenceChange}
        onDocumentDateChange={noop}
        onReceiptTotalChange={noop}
        onTaxExemptionReasonChange={noop}
        onDescriptionChange={noop}
        onCategoryChange={noop}
        onCommentChange={noop}
        onCurrencyChange={noop}
        onVatSummaryChange={noop}
        onAddVatSummaryRow={noop}
        onDeleteVatSummaryRow={noop}
        onUploadToToconline={noop}
        shouldShowWarning={false}
      />
    </NextIntlClientProvider>,
  );
  return { onSupplierTaxNumberChange, onExternalReferenceChange };
};

describe('ExtractedDataForm supplier NIF and invoice number', () => {
  it('shows the extracted values and reports edits', () => {
    const { onSupplierTaxNumberChange, onExternalReferenceChange } =
      renderForm();

    expect(screen.getByText('Supplier NIF (tax number):')).toBeInTheDocument();
    expect(screen.getByText('Supplier invoice number:')).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('503504564'), {
      target: { value: '980000000' },
    });
    fireEvent.change(screen.getByDisplayValue('FS 1A/12345'), {
      target: { value: 'FT 2026/7' },
    });

    expect(onSupplierTaxNumberChange).toHaveBeenCalledWith('980000000');
    expect(onExternalReferenceChange).toHaveBeenCalledWith('FT 2026/7');
  });
});
