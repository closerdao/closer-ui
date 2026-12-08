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
const EARLIER_PLURAL =
  'Earlier payments of 100 dated 2026-11-01 and 50 dated 2026-12-01 had been recorded and are now applied; check the plan before recording another payment';
const KEY_REUSED =
  'This idempotencyKey was already used for a payment with other details';
const CHECK_PLAN =
  'Check the payments listed on this plan before recording another payment.';
const PROOF = 'https://cdn.test/file/proof.pdf';
const STORED_KEY = '11111111-1111-4111-8111-111111111111';

const conflict = (message: string) =>
  Object.assign(new TRPCClientError(message), {
    data: { code: 'CONFLICT', httpStatus: 409 },
  });

const application = {
  _id: 'plan-1',
  status: 'paid',
  updated: '2026-12-01T00:00:00.000Z',
  outstandingDownPayment: 0,
  nextAmountDue: 100,
} as unknown as FinanceApplication;

const pdf = (name = 'proof.pdf') =>
  new File(['x'], name, { type: 'application/pdf' });

let uuids = 0;

const realCdn = process.env.NEXT_PUBLIC_CDN_URL;
beforeAll(() => {
  process.env.NEXT_PUBLIC_CDN_URL = 'https://cdn.test/photo/';
});
afterAll(() => {
  process.env.NEXT_PUBLIC_CDN_URL = realCdn;
});

const storedDraft = () =>
  JSON.parse(sessionStorage.getItem(STORAGE_KEY) as string);

const renderForm = (plan: FinanceApplication = application) => {
  const onApplied = jest.fn();
  const form = (next: FinanceApplication) => (
    <FinancedApplyPaymentForm
      applicationId="plan-1"
      application={next}
      onApplied={onApplied}
    />
  );
  const { container, unmount, rerender } = renderWithNextIntl(form(plan));
  const fileInput = container.querySelector(
    '#finance-payment-proof',
  ) as HTMLInputElement;
  const refetched = (next: FinanceApplication) => rerender(form(next));
  return { onApplied, fileInput, unmount, refetched };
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
  upload.mockResolvedValue(PROOF);
  sessionStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('FinancedApplyPaymentForm', () => {
  it('records the payment with the plan id and key, then refetches and clears the stored draft', async () => {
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
      proofUrl: PROOF,
      method: 'bank-transfer',
    });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(
      await screen.findByText('Payment applied successfully.'),
    ).toBeInTheDocument();
  });

  it('suggests the amount the API says is due next', () => {
    renderForm();

    expect(screen.getByLabelText('Amount')).toHaveValue(100);
  });

  it('labels the suggestion as the down payment while one is outstanding', () => {
    renderForm({
      ...application,
      outstandingDownPayment: 255.46,
      nextAmountDue: 255.46,
    });

    expect(screen.getByLabelText('Amount (Down payment)')).toHaveValue(255.46);
  });

  it('suggests nothing when the API sent no amount due', () => {
    renderForm({
      ...application,
      outstandingDownPayment: undefined,
      nextAmountDue: undefined,
    });

    expect(screen.getByLabelText('Amount')).toHaveValue(null);
  });

  it('after a payment and the refetch, resets the amount to the new amount due', async () => {
    apply.mockResolvedValue({ _id: 'plan-1' });
    const plan = { ...application, nextAmountDue: 63.86 };
    const { onApplied, fileInput, refetched } = renderForm(plan);

    await userEvent.clear(screen.getByLabelText('Amount'));
    await userEvent.type(screen.getByLabelText('Amount'), '127.72');
    await userEvent.upload(fileInput, pdf());
    await submit();
    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1));
    expect(apply.mock.calls[0][0].amount).toBe(127.72);

    refetched({ ...plan, updated: '2026-12-07T00:00:00.000Z' });

    expect(screen.getByLabelText('Amount')).toHaveValue(63.86);
  });

  it('retries with the same key, proof and details without uploading again', async () => {
    apply
      .mockRejectedValueOnce(new TRPCClientError('fetch failed'))
      .mockResolvedValueOnce({ _id: 'plan-1' });
    const { onApplied, fileInput } = renderForm();

    await userEvent.upload(fileInput, pdf());
    await userEvent.type(screen.getByLabelText('Note'), 'March');
    await submit();
    await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
    expect(storedDraft()).toEqual({
      idempotencyKey: keyOfCall(0),
      proofUrl: PROOF,
      amount: 100,
      method: 'bank-transfer',
      note: 'March',
    });

    await submit();

    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1));
    expect(upload).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[1][0]).toEqual(apply.mock.calls[0][0]);
  });

  it('after a reload resubmits the stored draft as it was', async () => {
    const draft = {
      idempotencyKey: STORED_KEY,
      proofUrl: 'https://cdn.test/file/stored.pdf',
      amount: 80,
      method: 'cash',
      date: '2026-12-01',
      note: 'March',
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    apply.mockResolvedValue({ _id: 'plan-1' });
    renderForm();

    expect(screen.getByText('stored.pdf')).toBeInTheDocument();
    expect(screen.getByLabelText('Amount')).toHaveValue(80);
    await submit();

    await waitFor(() =>
      expect(apply).toHaveBeenCalledWith({ id: 'plan-1', ...draft }),
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it.each([
    ['not JSON', '{'],
    ['a key that is not a UUID', { idempotencyKey: 'stored-key' }],
    ['a proof URL that is not text', { proofUrl: 42 }],
    ['an amount that is not a number', { amount: '80' }],
    ['an unknown method', { method: 'cheque' }],
  ])('discards a stored draft with %s and starts fresh', async (_case, bad) => {
    sessionStorage.setItem(
      STORAGE_KEY,
      typeof bad === 'string'
        ? bad
        : JSON.stringify({
            idempotencyKey: STORED_KEY,
            proofUrl: 'https://cdn.test/file/stored.pdf',
            amount: 80,
            method: 'cash',
            ...bad,
          }),
    );
    apply.mockResolvedValue({ _id: 'plan-1' });
    const { fileInput } = renderForm();

    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(screen.queryByText('stored.pdf')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Amount')).toHaveValue(100);
    expect(
      screen.getByRole('button', { name: 'Apply payment' }),
    ).toBeDisabled();

    await userEvent.upload(fileInput, pdf());
    await submit();

    await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
    expect(keyOfCall(0)).toMatch(/^00000000-/);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('with no CDN variable keeps the stored key, draft and https proof', async () => {
    const cdn = process.env.NEXT_PUBLIC_CDN_URL;
    delete process.env.NEXT_PUBLIC_CDN_URL;
    try {
      const draft = {
        idempotencyKey: STORED_KEY,
        proofUrl: 'https://storage.test/file/stored.pdf',
        amount: 80,
        method: 'cash',
        note: 'March',
      };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
      apply.mockResolvedValue({ _id: 'plan-1' });
      renderForm();

      expect(screen.getByText('stored.pdf')).toBeInTheDocument();
      await submit();

      await waitFor(() =>
        expect(apply).toHaveBeenCalledWith({ id: 'plan-1', ...draft }),
      );
      expect(upload).not.toHaveBeenCalled();
    } finally {
      process.env.NEXT_PUBLIC_CDN_URL = cdn;
    }
  });

  it('drops only a stored proof on another origin and keeps the key and draft', async () => {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        idempotencyKey: STORED_KEY,
        proofUrl: 'https://elsewhere.test/file/stored.pdf',
        amount: 80,
        method: 'cash',
      }),
    );
    apply.mockResolvedValue({ _id: 'plan-1' });
    const { fileInput } = renderForm();

    expect(storedDraft()).toEqual({
      idempotencyKey: STORED_KEY,
      amount: 80,
      method: 'cash',
    });
    expect(screen.queryByText('stored.pdf')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Amount')).toHaveValue(80);
    expect(
      screen.getByRole('button', { name: 'Apply payment' }),
    ).toBeDisabled();

    await userEvent.upload(fileInput, pdf());
    await submit();

    await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
    expect(keyOfCall(0)).toBe(STORED_KEY);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('shows a busy plan and keeps the key for a retry', async () => {
    apply.mockRejectedValueOnce(conflict(BUSY));
    const { onApplied, fileInput } = renderForm();

    await userEvent.upload(fileInput, pdf());
    await submit();

    expect(await screen.findByText(BUSY)).toBeInTheDocument();
    expect(screen.queryByText(CHECK_PLAN)).not.toBeInTheDocument();
    expect(onApplied).not.toHaveBeenCalled();
    expect(storedDraft().idempotencyKey).toBe(keyOfCall(0));
  });

  it.each([
    ['an earlier payment is now applied', EARLIER],
    ['earlier payments are now applied', EARLIER_PLURAL],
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
      expect(screen.getByText(CHECK_PLAN)).toBeInTheDocument();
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

  it('uploads a newly chosen file under the same key', async () => {
    upload
      .mockResolvedValueOnce('https://cdn.test/file/first.pdf')
      .mockResolvedValueOnce('https://cdn.test/file/second.pdf');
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
      'https://cdn.test/file/second.pdf',
    );
    expect(keyOfCall(1)).toBe(keyOfCall(0));
  });

  it.each([
    [
      'clears',
      () => userEvent.click(screen.getByRole('button', { name: /Remove/ })),
    ],
    [
      're-picks',
      () =>
        userEvent.upload(
          document.querySelector('#finance-payment-proof') as HTMLInputElement,
          pdf('other.pdf'),
        ),
    ],
  ])(
    'after the admin %s the proof, a reload keeps the key but not the old proof',
    async (_case, changeProof) => {
      apply
        .mockRejectedValueOnce(new TRPCClientError('fetch failed'))
        .mockResolvedValueOnce({ _id: 'plan-1' });
      const first = renderForm();

      await userEvent.upload(first.fileInput, pdf('transfer.pdf'));
      await submit();
      await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
      expect(storedDraft().proofUrl).toBe(PROOF);

      await changeProof();
      expect(storedDraft()).toEqual({
        idempotencyKey: keyOfCall(0),
        amount: 100,
        method: 'bank-transfer',
      });
      first.unmount();

      const { fileInput } = renderForm();
      expect(screen.queryByText('proof.pdf')).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Apply payment' }),
      ).toBeDisabled();

      await userEvent.upload(fileInput, pdf('new.pdf'));
      await submit();
      await waitFor(() => expect(apply).toHaveBeenCalledTimes(2));
      expect(keyOfCall(1)).toBe(keyOfCall(0));
      expect(upload).toHaveBeenCalledTimes(2);
    },
  );

  it('re-picking the proof after a lost response is refused, not recorded twice', async () => {
    apply
      .mockRejectedValueOnce(new TRPCClientError('fetch failed'))
      .mockRejectedValueOnce(conflict(KEY_REUSED));
    const { onApplied, fileInput } = renderForm();

    await userEvent.upload(fileInput, pdf('transfer.pdf'));
    await submit();
    await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));

    await userEvent.upload(fileInput, pdf('transfer.pdf'));
    await submit();

    expect(await screen.findByText(KEY_REUSED)).toBeInTheDocument();
    expect(keyOfCall(1)).toBe(keyOfCall(0));
    expect(onApplied).toHaveBeenCalledWith(null);
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(screen.queryByText('transfer.pdf')).not.toBeInTheDocument();

    apply.mockResolvedValueOnce({ _id: 'plan-1' });
    await userEvent.upload(fileInput, pdf());
    await submit();
    await waitFor(() => expect(apply).toHaveBeenCalledTimes(3));
    expect(keyOfCall(2)).not.toBe(keyOfCall(0));
  });

  it('disables every control while the payment is in flight', async () => {
    let settle: (value: unknown) => void = () => {};
    apply.mockReturnValueOnce(new Promise((resolve) => (settle = resolve)));
    const { fileInput } = renderForm();

    await userEvent.upload(fileInput, pdf());
    await submit();
    await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));

    expect(fileInput).toBeDisabled();
    expect(screen.getByLabelText('Amount')).toBeDisabled();
    expect(screen.getByLabelText('Payment date')).toBeDisabled();
    expect(screen.getByLabelText('Note')).toBeDisabled();
    expect(screen.getByRole('combobox')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: /Remove/ })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /Apply payment/ }),
    ).toBeDisabled();

    settle({ _id: 'plan-1' });
    expect(
      await screen.findByText('Payment applied successfully.'),
    ).toBeInTheDocument();
  });
});
