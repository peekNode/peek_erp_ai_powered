const salesProcessor = require('../processors/sales.processor');

// list 1000, cost 800: profit 200. Staff may give 5 % of the profit (10), the owner all of it (200).
const line = { name: 'Rice 5kg', listPrice: 1000, cost: 800, minPrice: 0, sellingPrice: 1000, discount: 0 };
const staff = { isOwner: false, allowDiscounts: true, staffPct: 5 };
const owner = { isOwner: true, allowDiscounts: true, staffPct: 5 };
const check = (l, rules) => () => salesProcessor.checkPrices([{ ...line, ...l }], rules);

describe('discount limits (a share of the profit)', () => {
  test('staff can give up to 5 % of the profit', () => {
    expect(check({ discount: 10 }, staff)).not.toThrow(); // 990
  });

  test('staff cannot give more than that', () => {
    expect(check({ discount: 11 }, staff)).toThrow(/lowest price you can give is 990.00/);
  });

  test('staff cannot get round the limit by lowering the price instead', () => {
    expect(check({ sellingPrice: 950 }, staff)).toThrow(/lowest price you can give is 990.00/);
  });

  test('a batch minimum price above the staff limit wins', () => {
    expect(check({ minPrice: 995, discount: 8 }, staff)).toThrow(/lowest price you can give is 995.00/);
  });

  test('with discounts switched off staff sell at the list price', () => {
    expect(check({ discount: 1 }, { ...staff, allowDiscounts: false })).toThrow(/1,000.00/);
  });

  test('staff never see the cost when the price is below it', () => {
    expect(check({ discount: 300 }, { ...staff, staffPct: 100 })).toThrow(/below what the item cost/);
  });

  test('the owner can give the whole profit, down to the cost price', () => {
    expect(check({ discount: 200 }, owner)).not.toThrow(); // 800 = cost
  });

  test('nobody, not even the owner, sells below cost', () => {
    expect(check({ discount: 201 }, owner)).toThrow(/below the cost price \(800.00\)/);
  });

  test('a price above the list price is always fine', () => {
    expect(check({ sellingPrice: 1200 }, staff)).not.toThrow();
  });
});
