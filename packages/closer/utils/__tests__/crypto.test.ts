import { buildVoteMessage, createVoteNonce } from '../crypto';

describe('buildVoteMessage', () => {
  const id = '64b7f0c2a1d3e4f5a6b7c8d9';
  const nonce = '0123456789abcdef0123456789abcdef';

  it('names the vote, the weight, the proposal and the nonce', () => {
    expect(
      buildVoteMessage({ id, vote: 'yes', votingWeight: 12.5, nonce }),
    ).toBe(
      'I am voting yes with 12.5 votes on proposal 64b7f0c2a1d3e4f5a6b7c8d9.\n\nNonce: 0123456789abcdef0123456789abcdef',
    );
  });

  it.each([
    [10, '10'],
    [0.1 + 0.2, '0.30000000000000004'],
    [1234567.891, '1234567.891'],
    [1e-7, '1e-7'],
  ])('writes the weight %d unrounded and ungrouped', (votingWeight, text) => {
    expect(
      buildVoteMessage({ id, vote: 'abstain', votingWeight, nonce }),
    ).toContain(`I am voting abstain with ${text} votes on`);
  });
});

describe('createVoteNonce', () => {
  it('is 32 lowercase hex characters, new every time', () => {
    const nonces = Array.from({ length: 50 }, createVoteNonce);

    nonces.forEach((nonce) => expect(nonce).toMatch(/^[0-9a-f]{32}$/));
    expect(new Set(nonces).size).toBe(50);
  });
});
