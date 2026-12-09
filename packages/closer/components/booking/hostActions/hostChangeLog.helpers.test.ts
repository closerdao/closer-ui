import en from '../../../locales/base-en.json';
import { hostChangeActionLabel } from './hostChangeLog.helpers';

// A copy of the actions the API wrote on 2026-12-09: a new one must be added here by hand.
const API_ACTIONS = [
  'set-status',
  'cancel',
  'approve',
  'reject',
  'adjust-fiat',
  'adjust-fiat-clamp',
  'unstaked-nights',
  'stranded-token-credit',
  'left-without-beds',
  'edit-guest-note',
  'edit-host-note',
  'do-not-auto-cancel',
  'settle-stripe',
  'clear-hold',
  'record-payment',
  'reverse-payment',
  'approve-crypto-claim',
  'reject-crypto-claim',
  'assign-beds',
  'modification-propose',
  'modification-confirm',
  'modification-approve',
  'modification-discard',
  'upgrade',
  'guests',
];

describe('hostChangeActionLabel', () => {
  it.each(API_ACTIONS)('labels %s with a base-en key', (action) => {
    const label = hostChangeActionLabel(action, (k) => `t:${k}`);
    expect(label).toMatch(/^t:/);
    expect(en).toHaveProperty([label.slice(2)]);
  });
});
