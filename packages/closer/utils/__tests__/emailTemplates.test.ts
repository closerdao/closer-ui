import { TRPCClientError } from '@trpc/client';

import { parseMessageFromError } from '../common';
import {
  fetchEmailTemplateVariables,
  fetchEmailTemplates,
  renderEmailTemplate,
  updateEmailTemplate,
} from '../emailTemplates';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    emailTemplate: {
      list: { query: jest.fn() },
      variables: { query: jest.fn() },
      update: { mutate: jest.fn() },
      render: { mutate: jest.fn() },
    },
  },
}));

const et = trpc.emailTemplate as unknown as {
  list: { query: jest.Mock };
  variables: { query: jest.Mock };
  update: { mutate: jest.Mock };
  render: { mutate: jest.Mock };
};

const welcome = { slug: 'welcome', name: 'Welcome' };
const trpcError = () =>
  new TRPCClientError('Email template not found: nope', {
    result: {
      error: {
        message: 'Email template not found: nope',
        code: -32004,
        data: { code: 'NOT_FOUND', httpStatus: 404 },
      },
    },
  } as never);

beforeEach(() => jest.resetAllMocks());

describe('fetchEmailTemplates', () => {
  it('calls emailTemplate.list and maps errors', async () => {
    et.list.query.mockResolvedValueOnce([welcome]);
    expect(await fetchEmailTemplates(100)).toEqual([welcome]);
    expect(et.list.query).toHaveBeenCalledWith({ limit: 100 });
    et.list.query.mockRejectedValueOnce(trpcError());
    const err = await fetchEmailTemplates(100).catch((e) => e);
    expect(parseMessageFromError(err)).toBe('Email template not found: nope');
  });
});

describe('fetchEmailTemplateVariables', () => {
  it('calls emailTemplate.variables and swallows a failure', async () => {
    et.variables.query.mockResolvedValueOnce(['a']);
    expect(await fetchEmailTemplateVariables()).toEqual(['a']);
    et.variables.query.mockRejectedValueOnce(trpcError());
    expect(await fetchEmailTemplateVariables()).toEqual([]);
  });
});

describe('updateEmailTemplate', () => {
  it('calls emailTemplate.update and maps errors', async () => {
    et.update.mutate.mockResolvedValueOnce({});
    await updateEmailTemplate('welcome', { name: 'W' });
    expect(et.update.mutate).toHaveBeenCalledWith({
      idOrSlug: 'welcome',
      data: { name: 'W' },
    });
    et.update.mutate.mockRejectedValueOnce(trpcError());
    const err = await updateEmailTemplate('welcome', {}).catch((e) => e);
    expect(parseMessageFromError(err)).toBe('Email template not found: nope');
  });
});

describe('renderEmailTemplate', () => {
  it('calls emailTemplate.render and maps errors', async () => {
    et.render.mutate.mockResolvedValueOnce({ html: '<p>y</p>' });
    expect(await renderEmailTemplate('welcome', { a: 1 }, true)).toBe(
      '<p>y</p>',
    );
    expect(et.render.mutate).toHaveBeenCalledWith({
      templateId: 'welcome',
      templateData: { a: 1 },
      sendToMe: true,
    });
    et.render.mutate.mockRejectedValueOnce(trpcError());
    const err = await renderEmailTemplate('x', {}, false).catch((e) => e);
    expect(parseMessageFromError(err)).toBe('Email template not found: nope');
  });
});
