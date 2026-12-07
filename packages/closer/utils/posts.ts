import { useEffect, useState } from 'react';

import { List, fromJS } from 'immutable';

import { throwApiError, trpc } from './trpc';

type Platform = Record<string, any>;

type ListInput = Parameters<typeof trpc.post.list.query>[0];
type CreateInput = Parameters<typeof trpc.post.create.mutate>[0];
type ParentType = ListInput['parentType'];

type Post = Record<string, any>;

// The `where` Post.tsx and PostList send.
export type PostWhere = {
  parentType: string;
  parentId?: string;
  channel?: string | null;
};

// Legacy `GET /post` newest first; `{}` stands for a post the caller cannot read.
export const fetchPosts = async <T = Post>(
  where: PostWhere,
  limit: number,
): Promise<T[]> => {
  const results = await trpc.post.list
    .query({
      ...where,
      parentType: where.parentType as ParentType,
      limit,
      sortBy: '-created',
    })
    .catch(throwApiError);
  return results as T[];
};

// Legacy `GET /count/post` over `{channel, created: {$gt: createdAfter}}`.
export const countPosts = async (
  channel: string,
  createdAfter?: string | null,
): Promise<number> => {
  return trpc.post.count
    .query(createdAfter ? { channel, createdAfter } : { channel })
    .catch(throwApiError);
};

export const createPost = async (
  data: Record<string, unknown>,
): Promise<Post> => {
  return trpc.post.create.mutate(data as CreateInput).catch(throwApiError);
};

// Legacy resolved whether or not the caller owned the post; tRPC's `{deleted: false}` is ignored alike.
export const deletePost = async (id: string): Promise<void> => {
  await trpc.post.remove.mutate({ id }).catch(throwApiError);
};

// The store filters ProposalComments sends: one parent's posts, or every post under a set of parents.
export type PostFilter = {
  where: { parentType: string; parentId: string | { $in: string[] } };
  limit: number;
};

// The store's `get` sends `sort_by: '-created'` unless the filter overrides it.
const toListInput = ({ where, limit }: PostFilter): ListInput => ({
  parentType: where.parentType as ParentType,
  ...(typeof where.parentId === 'string'
    ? { parentId: where.parentId }
    : { parentIds: where.parentId.$in }),
  limit,
  sortBy: '-created',
});

// The store's POST_SUCCESS match: every `where` value strictly equal, so an `$in` filter never takes a new post.
const matchesWhere = (where: PostFilter['where'], post: Post) =>
  Object.entries(where).every(([key, value]) => post[key] === value);

// The list, loading flag, force reload and post for `filter`, in local state.
export const usePosts = (platform: Platform, filter: PostFilter | null) => {
  const [trpcPosts, setTrpcPosts] = useState<List<any>>();
  const [trpcLoading, setTrpcLoading] = useState(false);
  const filterKey = JSON.stringify(filter);

  const query = async (current: PostFilter) =>
    fromJS(await trpc.post.list.query(toListInput(current))) as List<any>;

  useEffect(() => {
    // The store's find(newFilter) is empty until that filter loads, and stays empty if the read fails.
    setTrpcPosts(undefined);
    setTrpcLoading(Boolean(filter));
    if (!filter) return;
    let cancelled = false;
    query(filter)
      .then((posts) => {
        if (!cancelled) setTrpcPosts(posts);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setTrpcLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filterKey stands for filter
  }, [platform?.post, filterKey]);

  const reload = async () => {
    if (!filter) return;
    await query(filter).then(setTrpcPosts, () => {});
  };

  const create = async (data: Record<string, unknown>) => {
    const post = await trpc.post.create
      .mutate(data as CreateInput)
      .catch(throwApiError);
    if (filter && matchesWhere(filter.where, post)) {
      setTrpcPosts((posts) => posts?.unshift(fromJS(post)));
    }
  };

  return { posts: trpcPosts, isLoading: trpcLoading, reload, create };
};
