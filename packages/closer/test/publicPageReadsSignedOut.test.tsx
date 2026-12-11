import { renderHook } from '@testing-library/react';

import { usePageMenuSections } from '../hooks/usePageMenuSections';
import { useRBAC } from '../hooks/useRBAC';
import { fetchConfig } from '../utils/configs';
import { fetchMenuPages } from '../utils/pageMenu';

let mockUser: { _id: string } | null = null;
jest.mock('../contexts/auth', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../hooks/useConfig', () => ({ useConfig: () => ({}) }));
jest.mock('../utils/configs', () => ({
  fetchConfig: jest.fn(() => Promise.resolve({ data: { results: {} } })),
}));
jest.mock('../utils/pageMenu', () => ({
  ...jest.requireActual('../utils/pageMenu'),
  fetchMenuPages: jest.fn(() => Promise.resolve([])),
}));
jest.mock('next/router', () => ({ useRouter: () => ({ locale: 'en' }) }));
jest.mock('next-intl', () => ({ useTranslations: () => (k: string) => k }));

beforeEach(() => jest.clearAllMocks());

test('signed-out visitor makes no live rbac read', () => {
  mockUser = null;
  renderHook(() => useRBAC());
  expect(fetchConfig).not.toHaveBeenCalled();
});

test('signed-in member reads live rbac', () => {
  mockUser = { _id: 'u1' };
  renderHook(() => useRBAC());
  expect(fetchConfig).toHaveBeenCalledWith('rbac');
});

test('page menu is not read when disabled', () => {
  renderHook(() => usePageMenuSections(false));
  expect(fetchMenuPages).not.toHaveBeenCalled();
  renderHook(() => usePageMenuSections());
  expect(fetchMenuPages).toHaveBeenCalledTimes(1);
});
