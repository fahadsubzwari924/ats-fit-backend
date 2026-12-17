import { returningRows } from './returning-rows.util';

describe('returningRows', () => {
  it('reads the rows of an UPDATE … RETURNING result ([rows, count])', () => {
    expect(returningRows([[{ id: 1 }], 1])).toEqual([{ id: 1 }]);
  });

  it('gives no rows when the UPDATE matched nothing', () => {
    expect(returningRows([[], 0])).toEqual([]);
  });

  it('keeps plain rows as they are', () => {
    expect(returningRows([{ id: 1 }, { id: 2 }])).toEqual([
      { id: 1 },
      { id: 2 },
    ]);
  });

  it('gives no rows for anything else', () => {
    expect(returningRows(undefined)).toEqual([]);
  });
});
