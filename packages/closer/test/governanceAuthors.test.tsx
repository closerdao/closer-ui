import React from 'react';

import ProposalComments from '../components/Governance/ProposalComments';
import ProposalList from '../components/Governance/ProposalList';

import { waitFor } from '@testing-library/react';
import { fromJS } from 'immutable';

import { renderWithNextIntl } from './utils';

const KNOWN_USER_ID = 'u-known';

const knownUser = fromJS({ _id: KNOWN_USER_ID, screenname: 'Known' });
const platform = {
  user: {
    findOne: (id: string) => (id === KNOWN_USER_ID ? knownUser : undefined),
  },
  proposal: {},
};

const proposals = fromJS([
  { _id: 'p1', title: 'One', createdBy: 'u1', status: 'active' },
  { _id: 'p2', title: 'Two', createdBy: 'u2', status: 'active' },
  { _id: 'p3', title: 'Three', createdBy: 'u1', status: 'active' },
  { _id: 'p4', title: 'Four', createdBy: KNOWN_USER_ID, status: 'active' },
]);
const loadProposals = jest.fn();

const comments = fromJS([
  { _id: 'c1', content: 'a', createdBy: 'u1', created: '2026-01-01' },
  { _id: 'c2', content: 'b', createdBy: 'u2', created: '2026-01-02' },
]);
const replies = fromJS([
  {
    _id: 'r1',
    content: 'c',
    createdBy: 'u3',
    created: '2026-01-03',
    parentType: 'post',
    parentId: 'c1',
  },
  {
    _id: 'r2',
    content: 'd',
    createdBy: KNOWN_USER_ID,
    created: '2026-01-04',
    parentType: 'post',
    parentId: 'c2',
  },
]);

jest.mock('../contexts/platform', () => ({
  usePlatform: () => ({ platform }),
}));
jest.mock('../contexts/auth', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('../hooks/useConfig', () => ({ useConfig: () => ({}) }));
jest.mock('../hooks/useVotingPowerSupply', () => ({
  useVotingPowerSupply: () => ({ total: 0 }),
}));
jest.mock('../utils/proposals', () => ({
  useProposals: () => ({ proposals, isLoading: false, loadProposals }),
}));
jest.mock('../utils/posts', () => ({
  usePosts: (_platform: unknown, filter: any) => ({
    posts: filter?.where?.parentType === 'post' ? replies : comments,
    isLoading: false,
  }),
}));
jest.mock('../utils/users', () => ({
  loadUser: jest.fn(),
  loadUsersByIds: jest.fn(),
}));

const { loadUser, loadUsersByIds } = jest.requireMock('../utils/users');

beforeEach(() => jest.clearAllMocks());

describe('governance author loading', () => {
  it('loads proposal list authors in one by-ids request', async () => {
    renderWithNextIntl(<ProposalList />);

    await waitFor(() => expect(loadUsersByIds).toHaveBeenCalled());
    expect(loadUsersByIds).toHaveBeenLastCalledWith(platform, ['u1', 'u2']);
    expect(loadUser).not.toHaveBeenCalled();
  });

  it('loads comment and reply authors in one by-ids request', async () => {
    renderWithNextIntl(<ProposalComments proposal={{ _id: 'p1' } as any} />);

    await waitFor(() => expect(loadUsersByIds).toHaveBeenCalled());
    expect(loadUsersByIds).toHaveBeenLastCalledWith(platform, [
      'u1',
      'u3',
      'u2',
    ]);
    expect(loadUser).not.toHaveBeenCalled();
  });
});
