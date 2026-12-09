import { configDescription } from '../../config';
import { getValidationSchema } from '../validation.constants';

const fieldError = (name: string, value: string) =>
  getValidationSchema([])
    ?.safeParse({ [name]: value })
    .error?.flatten().fieldErrors[name];

describe('booking off-season config', () => {
  const booking = configDescription.find(({ slug }) => slug === 'booking');

  it('declares the five off-season keys with inert defaults', () => {
    expect(booking?.value).toMatchObject({
      offSeasonStart: { type: 'text', default: '' },
      offSeasonEnd: { type: 'text', default: '' },
      offSeasonRoles: { type: 'text', default: [] },
      offSeasonAllowEvents: { type: 'boolean', default: true },
      offSeasonAllowVolunteers: { type: 'boolean', default: true },
    });
  });

  it.each(['offSeasonStart', 'offSeasonEnd'])(
    '%s accepts an empty value or an English month name',
    (name) => {
      expect(fieldError(name, '')).toBeUndefined();
      expect(fieldError(name, 'December')).toBeUndefined();
      expect(fieldError(name, 'march')).toBeUndefined();
      expect(fieldError(name, 'Decembre')).toEqual([
        'Must be a valid month name in English',
      ]);
    },
  );
});
