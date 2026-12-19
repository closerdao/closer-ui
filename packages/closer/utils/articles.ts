import type { Article, ArticleWithAuthorInfo } from '../types/blog';
import { throwApiError, throwApiErrorWithLegacy404, trpc } from './trpc';

type CreateInput = Parameters<typeof trpc.article.create.mutate>[0];
type UpdateInput = Parameters<typeof trpc.article.update.mutate>[0]['data'];
type RelatedInput = Parameters<typeof trpc.article.related.query>[0];

type QueryValue = string | string[] | undefined;

// The API's default order; `{}` stands for an article the caller cannot read.
export const fetchArticles = async (limit: number): Promise<Article[]> => {
  const results = await trpc.article.list.query({ limit }).catch(throwApiError);
  return results as Article[];
};

// Legacy parsed `page` with parseFloat and fell back to the first page on NaN.
const toPage = (page: QueryValue) => {
  const value = parseFloat(String(page));
  return Number.isInteger(value) && value > 1 ? { page: value } : {};
};

export const fetchBlogArticles = async ({
  limit,
  sortBy,
  excludeCategory,
  page,
}: {
  limit: number;
  sortBy: string;
  excludeCategory: string;
  page: QueryValue;
}): Promise<Article[]> => {
  const results = await trpc.article.list
    .query({ limit, sortBy, excludeCategory, ...toPage(page) })
    .catch(throwApiError);
  return results as Article[];
};

export const fetchArticleCount = async (
  excludeCategory: string,
): Promise<number> => {
  return trpc.article.count.query({ excludeCategory }).catch(throwApiError);
};

// What legacy routed as `:search`: the path segment before any query string, percent-decoded.
const toLegacyParam = (value: string) => {
  const segment = value.split('?')[0];
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

// A missing or unreadable article rejects with legacy's 404.
export const fetchArticle = async (idOrSlug: string): Promise<Article> => {
  const result = await trpc.article.get
    .query({ idOrSlug: toLegacyParam(idOrSlug) })
    .catch(throwApiErrorWithLegacy404);
  return result as Article;
};

export const fetchRelatedArticles = async (input: {
  id: string;
  category?: string | null;
  tags?: (string | null)[];
}): Promise<ArticleWithAuthorInfo[]> => {
  const results = await trpc.article.related
    .query(input as RelatedInput)
    .catch(throwApiError);
  return results as ArticleWithAuthorInfo[];
};

export const searchArticles = async (keyword: string): Promise<Article[]> => {
  const results = await trpc.article.search
    .query({ keyword })
    .catch(throwApiError);
  return results as Article[];
};

export const fetchArticleTags = async (keyword: string): Promise<string[]> => {
  return trpc.article.tags.query({ keyword }).catch(throwApiError);
};

// Creates without an `_id`, updates with one; tRPC ignores the client slug on create.
export const saveArticle = async <T extends { _id?: string }>(
  data: T,
): Promise<T> => {
  const saved = await (
    data._id
      ? trpc.article.update.mutate({
          id: data._id,
          data: data as unknown as UpdateInput,
        })
      : trpc.article.create.mutate(data as unknown as CreateInput)
  ).catch(throwApiError);
  return saved as unknown as T;
};

export const deleteArticle = async (id: string): Promise<void> => {
  await trpc.article.remove.mutate({ id }).catch(throwApiError);
};
