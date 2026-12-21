const salesProcessor = require('../processors/sales.processor');

// list 1000, cost 800, batch minimum 900; staff may give 5 %
const line = { name: 'Rice 5kg', listPrice: 1000, cost: 800, minPrice: 0, sellingPrice: 1000, discount: 0 };
const staff = { isOwner: false, allowDiscounts: true, staffPct: 5 };
const owner = { isOwner: true, allowDiscounts: true, staffPct: 5 };
const check = (l, rules) => () => salesProcessor.checkPrices([{ ...line, ...l }], rules);

describe('discount limits', () => {
  test('staff can give a small discount', () => {
    expect(check({ discount: 50 }, staff)).not.toThrow(); // 950 = 5 % off
  });

  test('staff cannot go past the staff limit', () => {
    expect(check({ discount: 60 }, staff)).toThrow(/lowest price you can give is 950.00/);
  });

  test('staff cannot get round the limit by lowering the price instead', () => {
    expect(check({ sellingPrice: 900 }, staff)).toThrow(/lowest price you can give is 950.00/);
  });

  test('a batch minimum price above the staff limit wins', () => {
    expect(check({ minPrice: 980, discount: 30 }, staff)).toThrow(/lowest price you can give is 980.00/);
  });

  test('with discounts switched off staff sell at the list price', () => {
    expect(check({ discount: 1 }, { ...staff, allowDiscounts: false })).toThrow(/1,000.00/);
  });

  test('staff never see the cost when the price is below it', () => {
    expect(check({ discount: 300 }, { ...staff, staffPct: 50 })).toThrow(/below what the item cost/);
  });

  test('the owner can go down to the cost price', () => {
    expect(check({ discount: 200 }, owner)).not.toThrow(); // 800 = cost
  });

  test('nobody, not even the owner, sells below cost', () => {
    expect(check({ discount: 201 }, owner)).toThrow(/below the cost price \(800.00\)/);
  });

  test('a price above the list price is always fine', () => {
    expect(check({ sellingPrice: 1200 }, staff)).not.toThrow();
  });
});
