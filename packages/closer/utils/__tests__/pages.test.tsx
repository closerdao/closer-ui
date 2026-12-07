import { act, renderHook } from '@testing-library/react';
import { TRPCClientError } from '@trpc/client';

import { parseMessageFromError } from '../common';
import {
  createPageRecord,
  deletePageRecord,
  editPage,
  fetchPageRecordById,
  fetchPageRecordBySlug,
  fetchPages,
  generatePage,
  publishPage,
  updatePageRecord,
  useEditorPages,
} from '../pages';
import { trpc } from '../trpc';

jest.mock('../trpc', () => ({
  ...jest.requireActual('../trpc'),
  trpc: {
    page: {
      bySlug: { query: jest.fn() },
      list: { query: jest.fn() },
      get: { query: jest.fn() },
      create: { mutate: jest.fn() },
      update: { mutate: jest.fn() },
      remove: { mutate: jest.fn() },
      generate: { mutate: jest.fn() },
      edit: { mutate: jest.fn() },
      publish: { mutate: jest.fn() },
    },
  },
}));

const page = trpc.page as unknown as {
  bySlug: { query: jest.Mock };
  list: { query: jest.Mock };
  get: { query: jest.Mock };
  create: { mutate: jest.Mock };
  update: { mutate: jest.Mock };
  remove: { mutate: jest.Mock };
  generate: { mutate: jest.Mock };
  edit: { mutate: jest.Mock };
  publish: { mutate: jest.Mock };
};

const about = { _id: 'p1', slug: '/about', title: 'About' };
const press = { _id: 'p2', slug: '/press', title: 'Press' };

const makePlatform = () => ({
  page: {
    find: jest.fn(),
    get: jest.fn().mockResolvedValue(undefined),
    post: jest.fn(),
    patch: jest.fn(),
    generate: jest.fn(),
  },
});

const trpcError = (message: string, code: string, httpStatus: number) =>
  new TRPCClientError(message, {
    result: {
      error: {
        message,
        code: -32600,
        data: { code, httpStatus, zodError: null },
      },
    },
  });

beforeEach(() => {
  jest.clearAllMocks();
});

describe('on tRPC', () => {
  it('looks a slug up with page.bySlug', async () => {
    page.bySlug.query.mockResolvedValue(null);

    await expect(
      fetchPageRecordBySlug('/about', { cache: false }),
    ).resolves.toBeNull();
    expect(page.bySlug.query).toHaveBeenCalledWith({ slug: '/about' });
  });

  it('reads by id and lists in the default order', async () => {
    page.get.query.mockResolvedValue(about);
    page.list.query.mockResolvedValue([about, {}]);

    await expect(fetchPageRecordById('p1')).resolves.toEqual(about);
    await expect(fetchPages(500)).resolves.toEqual([about, {}]);

    expect(page.get.query).toHaveBeenCalledWith({ id: 'p1' });
    expect(page.list.query).toHaveBeenCalledWith({ limit: 500 });
  });

  it('creates, updates and removes without the store', async () => {
    const platform = makePlatform();
    page.create.mutate.mockResolvedValue(about);
    page.update.mutate.mockResolvedValue(about);
    page.remove.mutate.mockResolvedValue({ deleted: true });

    await expect(createPageRecord(platform, { title: 'About' })).resolves.toBe(
      about,
    );
    await updatePageRecord(platform, 'p1', { title: 'About' });
    await deletePageRecord('p1');

    expect(page.create.mutate).toHaveBeenCalledWith({ title: 'About' });
    expect(page.update.mutate).toHaveBeenCalledWith({
      id: 'p1',
      data: { title: 'About' },
    });
    expect(page.remove.mutate).toHaveBeenCalledWith({ id: 'p1' });
    expect(platform.page.post).not.toHaveBeenCalled();
  });

  it('rejects a failed write with the API error parseMessageFromError reads', async () => {
    page.update.mutate.mockRejectedValue(
      new TRPCClientError('Duplicate entry.', {
        result: {
          error: {
            message: 'Duplicate entry.',
            code: -32600,
            data: { code: 'BAD_REQUEST', httpStatus: 400, zodError: null },
          },
        },
      }),
    );

    await expect(
      updatePageRecord(makePlatform(), 'p1', {}),
    ).rejects.toMatchObject({
      message: 'Duplicate entry.',
      response: { status: 400, data: { error: 'Duplicate entry.' } },
    });
  });

  it('adapts generate, edit and publish to the results shape', async () => {
    const platform = makePlatform();
    const localization = { locales: ['pl'], errors: {} };
    page.generate.mutate.mockResolvedValue(about);
    page.edit.mutate.mockResolvedValue(about);
    page.publish.mutate.mockResolvedValue({ page: about, localization });

    await expect(generatePage(platform, 'An about page')).resolves.toEqual({
      results: about,
    });
    await expect(editPage('p1', 'Shorter')).resolves.toEqual({
      results: about,
    });
    await expect(
      publishPage('p1', { locales: ['pl'], localize: true }),
    ).resolves.toEqual({ results: about, localization });

    expect(page.generate.mutate).toHaveBeenCalledWith({
      prompt: 'An about page',
    });
    expect(page.edit.mutate).toHaveBeenCalledWith({
      id: 'p1',
      prompt: 'Shorter',
    });
    expect(page.publish.mutate).toHaveBeenCalledWith({
      id: 'p1',
      locales: ['pl'],
      localize: true,
    });
    expect(platform.page.generate).not.toHaveBeenCalled();
  });

  it('shows a non-editor the 401 Unauthorized legacy answered', async () => {
    page.edit.mutate.mockRejectedValue(
      trpcError('FORBIDDEN', 'FORBIDDEN', 403),
    );

    const error = await editPage('p1', 'Shorter').catch((e) => e);

    expect(error).toMatchObject({
      response: { status: 401, data: { error: 'Unauthorized' } },
    });
    expect(parseMessageFromError(error)).toBe('Unauthorized');
  });

  it('keeps the validation text formatPageSaveError splits, despite its zodError', async () => {
    const message = 'Page validation failed: sections.0.type: Invalid option';
    page.generate.mutate.mockRejectedValue(
      new TRPCClientError(message, {
        result: {
          error: {
            message,
            code: -32600,
            data: {
              code: 'BAD_REQUEST',
              httpStatus: 400,
              zodError: { formErrors: [], fieldErrors: { sections: ['x'] } },
            },
          },
        },
      }),
    );

    const error = await generatePage(makePlatform(), 'x').catch((e) => e);

    expect(error).toMatchObject({
      response: { status: 400, data: { error: message } },
    });
  });

  it('passes the missing-key and model errors through as the API wrote them', async () => {
    page.generate.mutate.mockRejectedValue(
      trpcError(
        'ANTHROPIC_API_KEY is not configured.',
        'PRECONDITION_FAILED',
        412,
      ),
    );
    page.publish.mutate.mockRejectedValue(
      trpcError('Model request failed: overloaded', 'BAD_GATEWAY', 502),
    );

    const missingKey = await generatePage(makePlatform(), 'x').catch((e) => e);
    const upstream = await publishPage('p1', {
      locales: [],
      localize: true,
    }).catch((e) => e);

    expect(parseMessageFromError(missingKey)).toBe(
      'ANTHROPIC_API_KEY is not configured.',
    );
    expect(parseMessageFromError(upstream)).toBe(
      'Model request failed: overloaded',
    );
  });

  it('keeps the editor list in local state, newest first, across mounts', async () => {
    const platform = makePlatform();
    page.list.query.mockResolvedValue([about, press]);
    const first = renderHook(() => useEditorPages(platform));

    expect(first.result.current.pages).toBeNull();
    await act(() => first.result.current.refresh());

    expect(page.list.query).toHaveBeenCalledWith({
      limit: 200,
      sortBy: '-created',
    });
    expect(first.result.current.pages).toEqual([about, press]);
    expect(platform.page.get).not.toHaveBeenCalled();
    first.unmount();

    const second = renderHook(() => useEditorPages(platform));
    expect(second.result.current.pages).toEqual([about, press]);
  });

  it('keeps the previous list when a refresh fails', async () => {
    page.list.query.mockResolvedValueOnce([about, press]);
    page.list.query.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useEditorPages(makePlatform()));

    await act(() => result.current.refresh());
    await act(() => result.current.refresh({ force: true }));

    expect(result.current.pages).toEqual([about, press]);
  });

  it('swaps an updated page into the list, as the store does', async () => {
    const renamed = { ...about, title: 'About us' };
    page.list.query.mockResolvedValue([about, press]);
    page.update.mutate.mockResolvedValue(renamed);
    const { result } = renderHook(() => useEditorPages(makePlatform()));

    await act(() => result.current.refresh());
    await act(async () => {
      await result.current.update('p1', { title: 'About us' });
    });

    expect(result.current.pages).toEqual([renamed, press]);
  });
});
