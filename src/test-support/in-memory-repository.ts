/**
 * Minimal in-memory stand-in for a TypeORM repository, for unit tests.
 * Supports flat equality `where` filters, a single-key `order`, and save/remove.
 */
type FindOptions<T> = {
  where?: Partial<Record<keyof T, unknown>>;
  order?: Partial<Record<keyof T, 'ASC' | 'DESC'>>;
};

export class InMemoryRepository<T extends { id: string }> {
  constructor(public readonly rows: T[] = []) {}

  find = jest.fn((options: FindOptions<T> = {}): Promise<T[]> => {
    const matching = this.rows.filter((row) =>
      Object.entries(options.where ?? {}).every(
        ([key, expected]) => row[key as keyof T] === expected,
      ),
    );
    return Promise.resolve(this.sort(matching, options.order));
  });

  findOne = jest.fn(async (options: FindOptions<T>): Promise<T | null> => {
    const [first] = await this.find(options);
    return first ?? null;
  });

  create = jest.fn((partial: Partial<T>): T => ({ ...partial }) as T);

  save = jest.fn((entity: T): Promise<T> => {
    if (!entity.id) entity.id = `generated-${this.rows.length + 1}`;
    if (!this.rows.includes(entity)) this.rows.push(entity);
    return Promise.resolve(entity);
  });

  private sort(rows: T[], order?: FindOptions<T>['order']): T[] {
    const [entry] = Object.entries(order ?? {});
    if (!entry) return rows;
    const [key, direction] = entry as [keyof T, 'ASC' | 'DESC'];
    const sign = direction === 'DESC' ? -1 : 1;
    return [...rows].sort((a, b) =>
      a[key] < b[key] ? -sign : a[key] > b[key] ? sign : 0,
    );
  }
}
