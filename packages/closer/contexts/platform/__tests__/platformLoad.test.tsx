import type { ReactNode } from 'react';

import { act, renderHook } from '@testing-library/react';

import { PlatformProvider, models, usePlatform } from '../platform';
import * as constants from '../platformActions';

const wrapper = ({ children }: { children: ReactNode }) => (
  <PlatformProvider>{children}</PlatformProvider>
);

const renderPlatform = () =>
  renderHook(() => usePlatform().platform, { wrapper });

const ada = { _id: 'u1', screenname: 'Ada' };

describe('platform store `load`', () => {
  it('stores what get loads where find and findOne read it', async () => {
    const { result } = renderPlatform();
    const filter = { where: { roles: 'member' } };

    let action: any;
    await act(async () => {
      action = await result.current.user.get(filter, {
        load: () => Promise.resolve([ada]),
      });
    });

    expect(action.type).toBe(constants.GET_SUCCESS);
    expect(result.current.user.find(filter).toJS()).toEqual([ada]);
    expect(result.current.user.findOne('u1').toJS()).toEqual(ada);
  });

  it('resolves a failed load as a failed request: nothing, the error kept', async () => {
    const { result } = renderPlatform();
    const error = new Error('Invalid input');

    let action: any;
    await act(async () => {
      action = await result.current.user.get(
        {},
        { load: () => Promise.reject(error) },
      );
    });

    expect(action).toBeUndefined();
    expect(result.current.user.areLoading({})).toBe(false);
    expect(result.current.toJS().user.byFilter['{}'].error).toBe(error);
  });

  it('stores what getCount and getOne load', async () => {
    const { result } = renderPlatform();
    const filter = { where: { roles: 'member' } };

    await act(async () => {
      await result.current.user.getCount(filter, {
        load: () => Promise.resolve(7),
      });
      await result.current.user.getOne('ada', {
        load: () => Promise.resolve(ada),
      });
    });

    expect(result.current.user.findCount(filter)).toBe(7);
    expect(result.current.user.findOne('ada').toJS()).toEqual(ada);
  });

  it('applies what patch loads to the stored user', async () => {
    const { result } = renderPlatform();

    let action: any;
    await act(async () => {
      action = await result.current.user.patch(
        'u1',
        { screenname: 'Ada L' },
        { load: () => Promise.resolve({ ...ada, screenname: 'Ada L' }) },
      );
    });

    expect(action.type).toBe(constants.PATCH_SUCCESS);
    expect(result.current.user.findOne('u1').get('screenname')).toBe('Ada L');
  });

  it('fails a read that has no load', async () => {
    const { result } = renderPlatform();
    const filter = { limit: 10 };

    await act(async () => {
      await result.current.user.get(filter);
    });

    expect(
      result.current.toJS().user.byFilter['{"limit":10}'].error.message,
    ).toBe('platform.user: pass a tRPC load');
  });

  it('keeps a post from adding entries beside the models', async () => {
    const { result } = renderPlatform();

    await act(async () => {
      await result.current.user.post({ screenname: 'Ada' });
    });

    expect(Object.keys(result.current.toJS()).sort()).toEqual(
      [...models].sort(),
    );
  });

  it('serves a repeat get, getOne and getCount from the cache', async () => {
    const { result } = renderPlatform();
    const load = jest.fn(() => Promise.resolve([ada]));
    const loadOne = jest.fn(() => Promise.resolve(ada));
    const loadCount = jest.fn(() => Promise.resolve(1));

    const actions: any[] = [];
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        actions.push(await result.current.user.get({}, { load }));
        actions.push(await result.current.user.getOne('u1', { load: loadOne }));
        actions.push(
          await result.current.user.getCount({}, { load: loadCount }),
        );
      });
    }

    expect(load).toHaveBeenCalledTimes(1);
    expect(loadOne).toHaveBeenCalledTimes(1);
    expect(loadCount).toHaveBeenCalledTimes(1);
    expect(actions.slice(3).map((action) => action.fromCache)).toEqual([
      true,
      true,
      true,
    ]);
  });
});
