import type { FC, ReactNode } from 'react';
import { createContext, useContext, useMemo, useReducer, useRef } from 'react';

import { List, Map, fromJS } from 'immutable';

import {
  createConfig,
  fetchConfig,
  fetchConfigs,
  replaceConfig,
  updateConfig,
} from '../../utils/configs';
import { fetchCreditsBalance } from '../../utils/credits';
import {
  type EngagementListFilter,
  approveEngagementOpportunity,
  dismissEngagementOpportunity,
  fetchEngagementOpportunities,
  fetchSampleEmail,
  patchEngagementOpportunity,
} from '../../utils/engagementOpportunities';
import * as constants from './platformActions';

type Doc = Map<string, unknown>;
type Entry = Map<string, unknown>;
type PlatformState = Map<string, unknown>;
type Filter = Record<string, unknown>;
type Body = { data: { results: unknown } };
type Load = () => Promise<unknown>;
type LoadOptions = { force?: boolean; load?: Load };

type Action =
  | { type: typeof constants.GET_ONE_INIT; model: string; id: unknown }
  | {
      type: typeof constants.GET_ONE_ERROR;
      model: string;
      id: unknown;
      error: unknown;
    }
  | {
      type: typeof constants.GET_ONE_SUCCESS;
      model: string;
      id: unknown;
      results: Doc;
      receivedAt?: number;
    }
  | { type: typeof constants.POST_INIT; model: string; filterKey: string }
  | {
      type: typeof constants.POST_ERROR;
      model: string;
      filterKey: string;
      data: Filter;
      error: unknown;
    }
  | {
      type: typeof constants.POST_SUCCESS;
      model: string;
      filterKey: string;
      id: unknown;
      results: Doc;
    }
  | {
      type: typeof constants.PATCH_INIT | typeof constants.PUT_INIT;
      model: string;
      _id: string;
      data: Filter;
    }
  | {
      type: typeof constants.PATCH_ERROR | typeof constants.PUT_ERROR;
      model: string;
      _id: string;
      data: Filter;
      error: unknown;
    }
  | {
      type: typeof constants.PATCH_SUCCESS | typeof constants.PUT_SUCCESS;
      model: string;
      _id: string;
      data?: unknown;
      results: Doc;
    }
  | { type: typeof constants.GET_INIT; model: string; filterKey: string }
  | {
      type: typeof constants.GET_ERROR;
      model: string;
      filterKey: string;
      error: unknown;
    }
  | {
      type: typeof constants.GET_SUCCESS;
      model: string;
      filterKey: string;
      results: List<Doc> | null | undefined;
      receivedAt: number;
      total?: number;
    }
  | { type: typeof constants.GET_COUNT_INIT; model: string; filterKey: string }
  | {
      type: typeof constants.GET_COUNT_ERROR;
      model: string;
      filterKey: string;
      error: unknown;
    }
  | {
      type:
        | typeof constants.GET_COUNT_SUCCESS
        | typeof constants.GET_SUM_SUCCESS;
      model: string;
      filterKey: string;
      results: unknown;
    }
  | {
      type: typeof constants.GET_BALANCE_SUCCESS;
      filterKey: string;
      results: unknown;
    };

export interface PlatformContextValue {
  platform: Record<string, any>;
}

// Outside a provider usePlatform() returns {}, as it always has.
const PlatformContext = createContext({} as PlatformContextValue);
export const models: readonly string[] = [
  'article',
  'application',
  'booking',
  'config',
  'channel',
  'event',
  'ticket',
  'listing',
  'message',
  'product',
  'post',
  'photo',
  'proposal',
  'resource',
  'session',
  'credit',
  'user',
  'volunteer',
  'lesson',
  'food',
  'interaction',
  'metric',
  'page',
  'charge',
  'sale',
  'financeapplication',
  'vote',
  'cohousingapplication',
  'engagementopportunity',
  'village',
];

const filterToKey = (filter: unknown) => JSON.stringify(filter) || '__';
// `load` reads or writes over tRPC; only config and engagement opportunities have a built-in one.
const request = (
  load: Load | undefined,
  fallback: () => Promise<Body>,
): Promise<Body> =>
  load ? load().then((results) => ({ data: { results } })) : fallback();
const noLoad = (model: string) =>
  Promise.reject(new Error(`platform.${model}: pass a tRPC load`));
const configOnly = (model: string, method: string) =>
  Promise.reject(new Error(`platform.${model}.${method}: config only`));
const CACHE_DURATION_MS = 5 * 60 * 1000;
const isFresh = (receivedAt: unknown) =>
  typeof receivedAt === 'number' && receivedAt > Date.now() - CACHE_DURATION_MS;
// init gives every model a byFilter map.
const byFilterOf = (state: PlatformState, model: string) =>
  state.getIn([model, 'byFilter']) as Map<string, Entry>;
const init = (state: PlatformState) => {
  return state.withMutations((map) => {
    models.forEach((model) => {
      map.set(
        model,
        Map({
          byId: Map(),
          byFilter: Map(),
        }),
      );
    });
  });
};
const initialState = init(Map<string, unknown>());

const reducer = (state: PlatformState, action: Action): PlatformState => {
  switch (action.type) {
    case constants.GET_ONE_INIT:
      return state.setIn([action.model, 'byId', action.id, 'loading'], true);
    case constants.GET_ONE_ERROR:
      return state.mergeIn(
        [action.model, 'byId', action.id],
        Map({
          error: action.error,
          loading: false,
        }),
      );
    case constants.GET_ONE_SUCCESS:
      return state.mergeIn(
        [action.model, 'byId', action.id],
        Map({
          data: action.results,
          loading: false,
          error: null,
          receivedAt: Date.now(),
        }),
      );
    case constants.POST_INIT:
    case constants.PATCH_INIT:
    case constants.PUT_INIT:
    case constants.POST_ERROR:
    case constants.PATCH_ERROR:
    case constants.PUT_ERROR:
      return state;
    case constants.POST_SUCCESS:
      return state.withMutations((map) => {
        const hasId = action.id != null && action.id !== '';
        if (hasId) {
          map.mergeIn(
            [action.model, 'byId', action.id],
            Map({
              data: action.results,
              loading: false,
              error: null,
              receivedAt: Date.now(),
            }),
          );
        }

        const byFilterMap = byFilterOf(map, action.model);
        if (hasId && byFilterMap) {
          byFilterMap.forEach((filterData, filterKey) => {
            const data = filterData.get('data') as List<Doc> | undefined;
            if (data) {
              try {
                const newItem = action.results;
                const currentFilter: { where?: Filter } = JSON.parse(filterKey);

                let matches = true;

                const { where } = currentFilter;
                if (where) {
                  Object.keys(where).forEach((key) => {
                    const filterValue = where[key];
                    const itemValue = newItem.get(key);
                    if (itemValue !== filterValue) {
                      matches = false;
                    }
                  });
                } else if (Object.keys(currentFilter).length === 0) {
                  matches = true;
                } else {
                  matches = false;
                }

                if (matches) {
                  map.setIn(
                    [action.model, 'byFilter', filterKey, 'data'],
                    data.unshift(newItem),
                  );
                }
              } catch {
                // Ignore parsing errors for invalid filter keys
              }
            }
          });
        }
      });
    case constants.PATCH_SUCCESS:
    case constants.PUT_SUCCESS:
      return state.withMutations((map) => {
        map.setIn(
          [action.model, 'byId', action._id],
          Map({
            data: action.results,
            loading: false,
            error: null,
            receivedAt: Date.now(),
          }),
        );

        byFilterOf(map, action.model).forEach((filterData, filterKey) => {
          const data = filterData.get('data') as List<Doc> | undefined;
          if (data) {
            const updatedIndex = data.findIndex(
              (item) => item.get('_id') === action._id,
            );
            if (updatedIndex !== -1) {
              map.setIn(
                [action.model, 'byFilter', filterKey, 'data', updatedIndex],
                action.results,
              );
            }
          }
        });
      });
    case constants.GET_INIT:
      return state.setIn(
        [action.model, 'byFilter', action.filterKey, 'loading'],
        true,
      );
    case constants.GET_ERROR:
      return state.mergeIn(
        [action.model, 'byFilter', action.filterKey],
        Map({
          error: action.error,
          loading: false,
        }),
      );
    case constants.GET_SUCCESS:
      return state.withMutations((map) => {
        map.setIn(
          [action.model, 'byFilter', action.filterKey],
          Map({
            data: action.results,
            loading: false,
            error: null,
            receivedAt: action.receivedAt,
          }),
        );
        if (action.results) {
          action.results.forEach((item) => {
            if (item.get('_id')) {
              map.setIn(
                [action.model, 'byId', item.get('_id')],
                Map({
                  data: item,
                  loading: false,
                  error: null,
                  receivedAt: action.receivedAt,
                }),
              );
            }
          });
        } else {
          console.warn('No results platform:GET_SUCCESS', action);
        }

        return map;
      });
    case constants.GET_COUNT_INIT:
      return state.setIn(
        [action.model, 'count', action.filterKey, 'loading'],
        true,
      );
    case constants.GET_COUNT_ERROR:
      return state.mergeIn(
        [action.model, 'count', action.filterKey],
        Map({
          error: action.error,
          loading: false,
        }),
      );
    case constants.GET_COUNT_SUCCESS:
      return state.setIn(
        [action.model, 'count', action.filterKey],
        Map({
          data: action.results,
          loading: false,
          error: null,
          receivedAt: Date.now(),
        }),
      );
    case constants.GET_SUM_SUCCESS:
      return state.setIn(
        [action.model, 'sum', action.filterKey],
        Map({
          data: action.results,
          loading: false,
          error: null,
          receivedAt: Date.now(),
        }),
      );
    case constants.GET_BALANCE_SUCCESS:
      return state.setIn(
        ['balance', action.filterKey],
        Map({
          data: action.results,
          loading: false,
          error: null,
          receivedAt: Date.now(),
        }),
      );
  }
};
export const PlatformProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const platform = useMemo(() => {
    const modelApi = (model: string) => ({
      // Find data in the state
      find: (filter?: Filter) =>
        stateRef.current.getIn([
          model,
          'byFilter',
          filterToKey(filter),
          'data',
        ]),
      findOne: (id: string) =>
        stateRef.current.getIn([model, 'byId'].concat(id, 'data')),
      findCount: (filter?: Filter) =>
        stateRef.current.getIn([model, 'count', filterToKey(filter), 'data']),
      findSum: (filter?: Filter) =>
        stateRef.current.getIn([model, 'sum', filterToKey(filter), 'data']),

      isLoading: (id: string) =>
        stateRef.current.getIn([model, 'byId', id, 'loading']),
      areLoading: (filter?: Filter) =>
        stateRef.current.getIn([
          model,
          'byFilter',
          filterToKey(filter),
          'loading',
        ]),

      // Manually store an object in the store
      set: (object: unknown) => {
        const results: Doc = fromJS(object);
        const action: Action = {
          results,
          receivedAt: Date.now(),
          id: results.get('_id'),
          model,
          type: constants.GET_ONE_SUCCESS,
        };
        dispatch(action);
      },
      // Loaders
      getOne: (id: string, opts: LoadOptions = {}) => {
        dispatch({ type: constants.GET_ONE_INIT, model, id });
        const useCache =
          !opts.force &&
          isFresh(stateRef.current.getIn([model, 'byId', id, 'receivedAt']));
        if (useCache) {
          return new Promise((resolve) =>
            resolve({
              type: constants.GET_ONE_SUCCESS,
              fromCache: true,
              results: stateRef.current.getIn([model, 'byId', id]),
            }),
          );
        }
        return request(opts.load, () =>
          model === 'config' ? fetchConfig(id) : noLoad(model),
        )
          .then((res) => {
            const results: Doc = fromJS(res.data.results);
            const action: Action = {
              results,
              id,
              model,
              type: constants.GET_ONE_SUCCESS,
            };
            dispatch(action);
            return action;
          })
          .catch((error) =>
            dispatch({
              error,
              id,
              model,
              type: constants.GET_ONE_ERROR,
            }),
          );
      },
      get: (filter?: Filter, opts: LoadOptions = {}) => {
        const defaultOptions: { sort_by: string; limit?: number } = {
          sort_by: '-created',
        };
        if (model === 'config' && !filter?.limit) {
          defaultOptions.limit = 100;
        }
        const options = Object.assign(defaultOptions, filter);
        const filterKey = filterToKey(filter);
        const useCache =
          !opts.force &&
          isFresh(
            stateRef.current.getIn([
              model,
              'byFilter',
              filterKey,
              'receivedAt',
            ]),
          );
        if (useCache) {
          return new Promise((resolve) =>
            resolve({
              filterKey,
              type: constants.GET_SUCCESS,
              fromCache: true,
              receivedAt: stateRef.current.getIn([
                model,
                'byFilter',
                filterKey,
                'receivedAt',
              ]),
              results: stateRef.current.getIn([
                model,
                'byFilter',
                filterKey,
                'data',
              ]),
            }),
          );
        }

        dispatch({ type: constants.GET_INIT, model, filterKey });
        return request(opts.load, () =>
          model === 'config' ? fetchConfigs(options) : noLoad(model),
        )
          .then((res) => {
            const action: Action = {
              results: fromJS(res.data.results),
              receivedAt: Date.now(),
              filterKey,
              model,
              type: constants.GET_SUCCESS,
            };
            dispatch(action);
            return action;
          })
          .catch((error) =>
            dispatch({
              error,
              filterKey,
              model,
              type: constants.GET_ERROR,
            }),
          );
      },
      getCount: (params?: Filter, opts: LoadOptions = {}) => {
        const filterKey = filterToKey(params);
        dispatch({ type: constants.GET_COUNT_INIT, model, filterKey });
        if (
          isFresh(
            stateRef.current.getIn([model, 'count', filterKey, 'receivedAt']),
          )
        ) {
          return new Promise((resolve) =>
            resolve({
              type: constants.GET_COUNT_SUCCESS,
              fromCache: true,
              results: stateRef.current.getIn([
                model,
                'count',
                filterKey,
                'data',
              ]),
            }),
          );
        }
        return request(opts.load, () => noLoad(model))
          .then((res) => {
            const results: unknown = fromJS(res.data.results);
            const action: Action = {
              results,
              filterKey,
              model,
              type: constants.GET_COUNT_SUCCESS,
            };
            dispatch(action);
            return action;
          })
          .catch((error) =>
            dispatch({
              error,
              filterKey,
              model,
              type: constants.GET_COUNT_ERROR,
            }),
          );
      },
      // A total read elsewhere (tRPC), kept where findCount and findSum read it.
      setCount: (filter: Filter | undefined, results: unknown) =>
        dispatch({
          results,
          filterKey: filterToKey(filter),
          model,
          type: constants.GET_COUNT_SUCCESS,
        }),
      setSum: (filter: Filter | undefined, results: unknown) =>
        dispatch({
          results,
          filterKey: filterToKey(filter),
          model,
          type: constants.GET_SUM_SUCCESS,
        }),
      post: (data: Filter) => {
        const filterKey = filterToKey(data);
        dispatch({ type: constants.POST_INIT, model, filterKey });
        return (
          model === 'config' ? createConfig(data) : configOnly(model, 'post')
        )
          .then((res) => {
            const results: Doc = fromJS(res.data.results);
            const action: Action = {
              results,
              id: results.get('_id'),
              filterKey,
              model,
              type: constants.POST_SUCCESS,
            };
            dispatch(action);
            return action;
          })
          .catch((error) =>
            dispatch({
              error,
              data,
              filterKey,
              model,
              type: constants.POST_ERROR,
            }),
          );
      },
      patch: (_id: string, data: Filter, opts: LoadOptions = {}) => {
        dispatch({ type: constants.PATCH_INIT, model, _id, data });
        return request(opts.load, () =>
          model === 'config'
            ? updateConfig(_id, data)
            : model === 'engagementopportunity'
              ? patchEngagementOpportunity(_id, data).then((body) => ({
                  data: body,
                }))
              : noLoad(model),
        )
          .then((res) => {
            const results: Doc = fromJS(res.data.results);
            const action: Action = {
              results,
              _id,
              data,
              model,
              type: constants.PATCH_SUCCESS,
            };
            dispatch(action);
            return action;
          })
          .catch((error) =>
            dispatch({
              error,
              _id,
              data,
              model,
              type: constants.PATCH_ERROR,
            }),
          );
      },
      put: (_id: string, data: Filter) => {
        dispatch({ type: constants.PUT_INIT, model, _id, data });
        return (
          model === 'config'
            ? replaceConfig(_id, data)
            : configOnly(model, 'put')
        )
          .then((res) => {
            const results: Doc = fromJS(res.data.results);
            const action: Action = {
              results,
              _id,
              data,
              model,
              type: constants.PUT_SUCCESS,
            };
            dispatch(action);
            return action;
          })
          .catch((error) =>
            dispatch({
              error,
              _id,
              data,
              model,
              type: constants.PUT_ERROR,
            }),
          );
      },
    });

    const fetchList = (filter: EngagementListFilter) => {
      const filterKey = filterToKey(filter);
      dispatch({
        type: constants.GET_INIT,
        model: 'engagementopportunity',
        filterKey,
      });
      return fetchEngagementOpportunities(filter)
        .then((data) => {
          const results: List<Doc> = fromJS(data.results);
          const total =
            typeof data.total === 'number'
              ? data.total
              : typeof data.count === 'number'
                ? data.count
                : results.size;
          const action: Action = {
            results,
            receivedAt: Date.now(),
            filterKey,
            model: 'engagementopportunity',
            type: constants.GET_SUCCESS,
            total,
          };
          dispatch(action);
          return action;
        })
        .catch((error) =>
          dispatch({
            error,
            filterKey,
            model: 'engagementopportunity',
            type: constants.GET_ERROR,
          }),
        );
    };

    const approve = (_id: string, data: Filter = {}) =>
      approveEngagementOpportunity(_id, data).then((body) => {
        const res = { data: body };
        const results: Doc = fromJS(body.results);
        dispatch({
          type: constants.PATCH_SUCCESS,
          results,
          _id,
          model: 'engagementopportunity',
          data,
        });
        return res;
      });

    const dismiss = (_id: string, data: { note?: string } = {}) =>
      dismissEngagementOpportunity(_id, data).then((body) => {
        const res = { data: body };
        const results: Doc = fromJS(body.results);
        dispatch({
          type: constants.PATCH_SUCCESS,
          results,
          _id,
          model: 'engagementopportunity',
          data,
        });
        return res;
      });

    const sampleEmail = (data: Parameters<typeof fetchSampleEmail>[0]) =>
      fetchSampleEmail(data);

    const bookings = {
      confirm: (_id: string, reason: string) =>
        import('../../utils/stays.api')
          .then(({ approveStayRequest }) => approveStayRequest(_id, reason))
          .then((stay) => {
            const results: Doc = fromJS(stay);
            const action: Action = {
              results,
              _id,
              model: 'booking',
              type: constants.PATCH_SUCCESS,
            };
            dispatch(action);
            return action;
          }),
      reject: (_id: string, reason: string) =>
        import('../../utils/stays.api')
          .then(({ rejectStayRequest }) => rejectStayRequest(_id, reason))
          .then((stay) => {
            const results: Doc = fromJS(stay);
            const action: Action = {
              results,
              _id,
              model: 'booking',
              type: constants.PATCH_SUCCESS,
            };
            dispatch(action);
            return action;
          }),
      checkIn: (_id: string) =>
        import('../../utils/stays.api')
          .then(({ checkInStay }) => checkInStay(_id))
          .then((stay) => {
            const results: Doc = fromJS(stay);
            const action: Action = {
              results,
              _id,
              model: 'booking',
              type: constants.PATCH_SUCCESS,
            };
            dispatch(action);
            return action;
          }),
      checkOut: (_id: string) =>
        import('../../utils/stays.api')
          .then(({ checkOutStay }) => checkOutStay(_id))
          .then((stay) => {
            const results: Doc = fromJS(stay);
            const action: Action = {
              results,
              _id,
              model: 'booking',
              type: constants.PATCH_SUCCESS,
            };
            dispatch(action);
            return action;
          }),
    };

    const credits = {
      getBalance: () =>
        fetchCreditsBalance().then((balance) => {
          const results: unknown = fromJS(balance);
          const action: Action = {
            filterKey: 'credits',
            results,
            type: constants.GET_BALANCE_SUCCESS,
          };
          dispatch(action);
          return action;
        }),

      findBalance: (filterKey: string) => {
        return stateRef.current.getIn(['balance', filterKey, 'data']);
      },
    };

    return {
      toJS: () => stateRef.current.toJS(),
      ...Object.fromEntries(models.map((model) => [model, modelApi(model)])),
      engagementopportunity: {
        ...modelApi('engagementopportunity'),
        fetchList,
        approve,
        dismiss,
        sampleEmail,
      },
      bookings,
      credits,
    };
  }, []);
  const contextValue = useMemo<PlatformContextValue>(
    () => ({ platform }),
    [platform, state],
  );

  return (
    <PlatformContext.Provider value={contextValue}>
      {children}
    </PlatformContext.Provider>
  );
};

export const usePlatform = () => useContext(PlatformContext);
