// Shared tRPC client mock: every `.query`/`.mutate` path is a lazy `jest.fn()` that rejects until mocked.
import type { trpc } from '../utils/trpc';

type Mocked<T> = {
  [K in keyof T]: T[K] extends (...args: never[]) => unknown
    ? jest.Mock
    : Mocked<T[K]>;
};

// shortcut: procedure paths and kinds are checked, values are loose (`jest.Mock`); typing values needs full fixtures in ~70 suites.
/** The client's own routes: a misspelt or removed procedure fails typecheck. */
export type TrpcMock = Mocked<typeof trpc>;

const PROCEDURE_CALLS = new Set(['query', 'mutate']);
const ROUTE_NAME = /^[a-zA-Z][a-zA-Z0-9]*$/;
// Read by promises, jest's matchers and pretty-format: none of them is a route.
const NOT_A_ROUTE = new Set([
  'then',
  'toJSON',
  'asymmetricMatch',
  'nodeType',
  'tagName',
  'constructor',
]);

// A mock that answers `undefined` (nothing set, or reset) gives `fallback()` instead.
const orElse = (fn: jest.Mock, fallback: () => unknown): jest.Mock =>
  new Proxy(fn, {
    apply: (target, self, args) => {
      const result = Reflect.apply(target, self, args);
      return result === undefined ? fallback() : result;
    },
  });

const procedures = new Map<string, jest.Mock>();

const route = (path: string): unknown => {
  const children: Record<string, unknown> = Object.create(null);
  return new Proxy(children, {
    get: (target, key) => {
      if (typeof key !== 'string' || NOT_A_ROUTE.has(key)) return undefined;
      if (!ROUTE_NAME.test(key)) return undefined;
      if (!(key in target)) {
        const childPath = `${path}.${key}`;
        if (PROCEDURE_CALLS.has(key)) {
          const procedure = jest.fn().mockName(childPath);
          procedures.set(childPath, procedure);
          target[key] = orElse(procedure, () =>
            Promise.reject(
              new Error(`${childPath} was called but no test mocked it`),
            ),
          );
        } else {
          target[key] = route(childPath);
        }
      }
      return target[key];
    },
  });
};

/** What `trpc` is in a suite that mocks `utils/trpc`. */
export const trpcMock = route('trpc') as TrpcMock;

/** What `trpcFor(token)` answers: the server render's client, kept apart from `trpc`. */
export const trpcForMock = route('trpcFor()') as TrpcMock;

/** Every procedure called since the last clear, as `trpc.food.list.query`. */
export const calledProcedures = () =>
  [...procedures].filter(([, fn]) => fn.mock.calls.length).map(([p]) => p);

const trpcFor = orElse(jest.fn(), () => trpcForMock);
const plainTrpc = orElse(jest.fn(), () => trpcMock);

/** Back to "every procedure rejects until mocked"; `utils/test/jest.setup.ts` runs it after each test. */
export const resetTrpcMock = () => {
  procedures.forEach((procedure) => procedure.mockReset());
  trpcFor.mockReset();
  plainTrpc.mockReset();
};

/** The `utils/trpc` module with `trpc` and `trpcFor` mocked, everything else real. */
export const mockTrpcModule = () => ({
  ...jest.requireActual('../utils/trpc'),
  trpc: trpcMock,
  trpcFor,
});

/** The `utils/trpcBase` module with `plainTrpc()` answering `trpcMock`. */
export const mockTrpcBaseModule = () => ({
  ...jest.requireActual('../utils/trpcBase'),
  plainTrpc,
});
