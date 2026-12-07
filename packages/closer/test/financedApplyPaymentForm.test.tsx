import FinancedApplyPaymentForm from '../components/FinancedApplyPaymentForm';

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TRPCClientError } from '@trpc/client';

import type { FinanceApplication } from '../types/subscriptions';
import { uploadFinancePaymentProof } from '../utils/financeApplyPayment';
import { trpcMock } from './trpcMock';
import { renderWithNextIntl } from './utils';

jest.mock('../utils/trpc', () => require('./trpcMock').mockTrpcModule());

jest.mock('../utils/financeApplyPayment', () => ({
  ...jest.requireActual('../utils/financeApplyPayment'),
  uploadFinancePaymentProof: jest.fn(),
}));

const upload = uploadFinancePaymentProof as jest.Mock;
const apply = trpcMock.token.applyFinancePayment.mutate;

const STORAGE_KEY = 'financePayment:plan-1';
const BUSY = 'Another update to this plan is in progress; try again';
const EARLIER =
  'An earlier payment of 100 dated 2026-12-01 had been recorded and is now applied; check the plan before recording another payment';
const KEY_REUSED =
  'This idempotencyKey was already used for a payment with other details';

const conflict = (message: string) =>
  Object.assign(new TRPCClientError(message), {
    data: { code: 'CONFLICT', httpStatus: 409 },
  });

const application = {
  _id: 'plan-1',
  status: 'paid',
  paymentsScheduled: {
    '2026-12': {
      status: 'pending',
      amountDue: 100,
      amountPaid: 0,
      paymentDate: '',
    },
  },
} as unknown as FinanceApplication;

const pdf = (name = 'proof.pdf') =>
  new File(['x'], name, { type: 'application/pdf' });

let uuids = 0;

const renderForm = () => {
  const onApplied = jest.fn();
  const { container } = renderWithNextIntl(
    <FinancedApplyPaymentForm
      applicationId="plan-1"
      application={application}
      onApplied={onApplied}
    />,
  );
  const fileInput = container.querySelector(
    '#finance-payment-proof',
  ) as HTMLInputElement;
  return { onApplied, fileInput };
};

const submit = () =>
  userEvent.click(screen.getByRole('button', { name: 'Apply payment' }));

const keyOfCall = (n: number) => apply.mock.calls[n][0].idempotencyKey;

beforeEach(() => {
  uuids = 0;
  jest
    .spyOn(globalThis.crypto, 'randomUUID')
    .mockImplementation(
      () => `00000000-0000-4000-8000-${String(++uuids).padStart(12, '0')}`,
    );
  upload.mockReset();
  upload.mockResolvedValue('https://files.test/proof.pdf');
  sessionStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('FinancedApplyPaymentForm', () => {
  it('records the payment with the plan id and key, then refetches and clears the stored key', async () => {
    const updated = { _id: 'plan-1', status: 'paid' };
    apply.mockResolvedValue(updated);
    const { onApplied, fileInput } = renderForm();

    await userEvent.upload(fileInput, pdf());
    await submit();

    await waitFor(() => expect(onApplied).toHaveBeenCalledWith(updated));
    expect(apply).toHaveBeenCalledWith({
      id: 'plan-1',
      idempotencyKey: expect.stringMatching(/^00000000-/),
      amount: 100,
      proofUrl: 'https://files.test/proof.pdf',
      method: 'bank-transfer',
    });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(
      await screen.findByText('Payment applied successfully.'),
    ).toBeInTheDocument();
  });

  it('retries with the same key and proof without uploading again', async () => {
    apply
      .mockRejectedValueOnce(new TRPCClientError('fetch failed'))
      .mockResolvedValueOnce({ _id: 'plan-1' });
    const { onApplied, fileInput } = renderForm();

    await userEvent.upload(fileInput, pdf());
    await submit();
    await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY) as string)).toEqual({
      idempotencyKey: keyOfCall(0),
      proofUrl: 'https://files.test/proof.pdf',
    });

    await submit();

    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1));
    expect(upload).toHaveBeenCalledTimes(1);
    expect(keyOfCall(1)).toBe(keyOfCall(0));
    expect(apply.mock.calls[1][0].proofUrl).toBe(
      apply.mock.calls[0][0].proofUrl,
    );
  });

  it('after a reload resubmits the stored key and proof', async () => {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        idempotencyKey: 'stored-key',
        proofUrl: 'https://files.test/stored.pdf',
      }),
    );
    apply.mockResolvedValue({ _id: 'plan-1' });
    renderForm();

    expect(screen.getByText('stored.pdf')).toBeInTheDocument();
    await submit();

    await waitFor(() =>
      expect(apply).toHaveBeenCalledWith(
        expect.objectContaining({
          idempotencyKey: 'stored-key',
          proofUrl: 'https://files.test/stored.pdf',
        }),
      ),
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it('shows a busy plan and keeps the key for a retry', async () => {
    apply.mockRejectedValueOnce(conflict(BUSY));
    const { onApplied, fileInput } = renderForm();

    await userEvent.upload(fileInput, pdf());
    await submit();

    expect(await screen.findByText(BUSY)).toBeInTheDocument();
    expect(onApplied).not.toHaveBeenCalled();
    expect(
      JSON.parse(sessionStorage.getItem(STORAGE_KEY) as string).idempotencyKey,
    ).toBe(keyOfCall(0));
  });

  it.each([
    ['an earlier payment is now applied', EARLIER],
    ['the key was used with other details', KEY_REUSED],
  ])(
    'when %s, shows it, refetches the plan and starts a new key',
    async (_case, message) => {
      apply
        .mockRejectedValueOnce(conflict(message))
        .mockResolvedValueOnce({ _id: 'plan-1' });
      const { onApplied, fileInput } = renderForm();

      await userEvent.upload(fileInput, pdf());
      await submit();

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(onApplied).toHaveBeenCalledWith(null);
      expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
      expect(apply).toHaveBeenCalledTimes(1);
      expect(
        screen.getByRole('button', { name: 'Apply payment' }),
      ).toBeDisabled();

      await userEvent.upload(fileInput, pdf());
      await submit();

      await waitFor(() => expect(apply).toHaveBeenCalledTimes(2));
      expect(keyOfCall(1)).not.toBe(keyOfCall(0));
    },
  );

  it('uploads a newly chosen file and sends it under a new key', async () => {
    upload
      .mockResolvedValueOnce('https://files.test/first.pdf')
      .mockResolvedValueOnce('https://files.test/second.pdf');
    apply
      .mockRejectedValueOnce(new TRPCClientError('fetch failed'))
      .mockResolvedValueOnce({ _id: 'plan-1' });
    const { fileInput } = renderForm();

    await userEvent.upload(fileInput, pdf('first.pdf'));
    await submit();
    await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));

    await userEvent.upload(fileInput, pdf('second.pdf'));
    await submit();

    await waitFor(() => expect(apply).toHaveBeenCalledTimes(2));
    expect(upload).toHaveBeenCalledTimes(2);
    expect(apply.mock.calls[1][0].proofUrl).toBe(
      'https://files.test/second.pdf',
    );
    expect(keyOfCall(1)).not.toBe(keyOfCall(0));
  });
});
