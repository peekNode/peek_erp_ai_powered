jest.mock('../../config/database', () => ({ sequelize: { query: jest.fn() } }));
const { sequelize } = require('../../config/database');
const { generateCode } = require('../codeGenerator');

/** Behaves like the number_counters table, starting at `last` (undefined = no counter yet). */
function counter(last) {
  sequelize.query.mockImplementation(async (_sql, { replacements: { floor } }) => {
    if (last === undefined && floor === undefined) return [[]];
    last = BigInt(Math.max(Number(last || 0), floor || 0)) + 1n;
    return [[{ last_number: String(last) }]];
  });
}
const repository = (taken = []) => ({
  countAllForBusiness: jest.fn().mockResolvedValue(taken.length),
  findByBusinessAndCode: jest.fn(async (_b, code) => (taken.includes(code) ? {} : null)),
});

describe('generateCode', () => {
  test('starts at 1 for a new business', async () => {
    counter();
    expect(await generateCode('SAL', 'b', repository())).toBe('SAL-0001');
  });

  test('continues after existing rows when there is no counter yet', async () => {
    counter();
    expect(await generateCode('PO', 'b', repository(['PO-0001', 'PO-0002']))).toBe('PO-0003');
  });

  test('has no highest number and does not count rows', async () => {
    const repo = repository();
    counter(9999);
    expect(await generateCode('SAL', 'b', repo)).toBe('SAL-10000');
    counter(999999999999);
    expect(await generateCode('SAL', 'b', repo)).toBe('SAL-1000000000000');
    expect(repo.countAllForBusiness).not.toHaveBeenCalled();
  });

  test('skips numbers that were typed in by hand', async () => {
    counter(1);
    expect(await generateCode('CST', 'b', repository(['CST-0002', 'CST-0003']))).toBe('CST-0004');
  });

  test('gives different numbers to simultaneous requests', async () => {
    counter(5);
    const tills = Array.from({ length: 20 }, () => generateCode('SAL', 'b', repository()));
    const codes = await Promise.all(tills);
    expect(new Set(codes).size).toBe(20);
  });
});
