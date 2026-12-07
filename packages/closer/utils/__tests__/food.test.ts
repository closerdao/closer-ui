import { trpcMock } from '../../test/trpcMock';
import { fetchFoodOptions, foodEditModelBackend } from '../food';

jest.mock('../trpc', () => require('../../test/trpcMock').mockTrpcModule());

const food = trpcMock.food;

const basic = { _id: 'f1', name: 'Basic', price: 12 };

beforeEach(() => {
  jest.clearAllMocks();
});

describe('fetchFoodOptions', () => {
  it('returns food.list in the legacy results shape', async () => {
    food.list.query.mockResolvedValue([basic, {}]);

    await expect(fetchFoodOptions({ limit: 1 })).resolves.toEqual([basic, {}]);
    expect(food.list.query).toHaveBeenCalledWith({ limit: 1 });
  });

  it('rejects when the request fails', async () => {
    food.list.query.mockRejectedValue(new Error('boom'));

    await expect(fetchFoodOptions()).rejects.toThrow('boom');
  });
});

describe('foodEditModelBackend', () => {
  describe('on tRPC', () => {
    it('loads by id or slug', async () => {
      food.get.query.mockResolvedValue(basic);

      await expect(foodEditModelBackend().load!('f1')).resolves.toBe(basic);
      expect(food.get.query).toHaveBeenCalledWith({ idOrSlug: 'f1' });
    });

    it('creates without an id and updates with one', async () => {
      food.create.mutate.mockResolvedValue(basic);
      food.update.mutate.mockResolvedValue(basic);
      const { save } = foodEditModelBackend();

      await save!({ name: 'Basic' });
      await save!({ name: 'Basic' }, 'f1');

      expect(food.create.mutate).toHaveBeenCalledWith({ name: 'Basic' });
      expect(food.update.mutate).toHaveBeenCalledWith({
        idOrSlug: 'f1',
        data: { name: 'Basic' },
      });
    });

    it('removes by id', async () => {
      food.remove.mutate.mockResolvedValue({ deleted: false });

      await expect(foodEditModelBackend().remove!('f1')).resolves.toBe(
        undefined,
      );
      expect(food.remove.mutate).toHaveBeenCalledWith({ id: 'f1' });
    });

    it('rejects with the error EditModel already knows how to show', async () => {
      food.create.mutate.mockRejectedValue(new Error('Duplicate entry.'));

      await expect(foodEditModelBackend().save!({})).rejects.toThrow(
        'Duplicate entry.',
      );
    });
  });
});
