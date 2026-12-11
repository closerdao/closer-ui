import { clientMessages } from './clientMessages';

it('keeps only the client strings and the keys the blocks reference', () => {
  const messages = {
    navigation_sign_out: 'Sign out',
    hero_title: 'Welcome',
    unrelated_key: 'Never shipped',
  };
  const sections = [
    { type: 'hero', data: { content: { title: '_i18n_hero_title' } } },
    { type: 'cta', data: { content: { title: '_i18n_missing_key' } } },
  ];
  expect(clientMessages(messages, sections)).toEqual({
    navigation_sign_out: 'Sign out',
    hero_title: 'Welcome',
  });
});
